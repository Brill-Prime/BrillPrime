import React, { useCallback, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  type ScaledSize,
  Image,
  Alert,
  type ImageStyle,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AttachmentUploader, { Attachment } from '../../components/AttachmentUploader';
import { communicationService, ChatMessage, Conversation } from '../../services/communicationService';
import { typingIndicatorService, TypingIndicator } from '../../services/typingIndicatorService';
import { useAuthStatus } from '../../features/auth/authStatus';
import { useFeatureData } from '../../contexts/FeatureDataContext';

const messageImageStyle: ImageStyle = {
  width: 200,
  height: 150,
  borderRadius: 8,
};

export default function ChatScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [showAttachmentUploader, setShowAttachmentUploader] = useState(false);
  const [otherParticipantTyping, setOtherParticipantTyping] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const { session, role } = useAuthStatus();
  const { chatRevision } = useFeatureData();
  const userId = session?.user.id ?? null;
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadConversation = useCallback(async () => {
    if (!conversationId) {
      setConversation(null);
      setHasError(true);
      return;
    }

    const response = await communicationService.getConversation(conversationId);
    if (!response.success || !response.data) {
      console.error('Unable to load conversation:', response.error);
      setConversation(null);
      setHasError(true);
      return;
    }
    setConversation(response.data);
  }, [conversationId]);

  const loadMessages = useCallback(async () => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    const response = await communicationService.getMessages(conversationId, 100, 0);
    if (!response.success || !Array.isArray(response.data)) {
      console.error('Unable to load messages:', response.error);
      setHasError(true);
      return;
    }
    setMessages(response.data);
  }, [conversationId]);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }: { window: ScaledSize }) => {
      setScreenData(window);
    });
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    let active = true;
    setLoadedForUserId(null);
    if (!userId) {
      setMessages([]);
      setConversation(null);
      setHasError(false);
      setLoading(false);
      return () => {
        active = false;
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        void typingIndicatorService.cleanup();
      };
    }

    setMessages([]);
    setConversation(null);
    setHasError(false);
    setLoading(true);
    void Promise.all([loadConversation(), loadMessages()])
      .catch((error) => {
        console.error('Unable to initialize conversation:', error);
        if (active) setHasError(true);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadedForUserId(userId);
        }
      });
    const unsubscribeTyping = typingIndicatorService.onTypingIndicator(
      (indicator: TypingIndicator) => {
        if (indicator.conversationId === conversationId) {
          setOtherParticipantTyping(indicator.isTyping);
        }
      },
    );
    void typingIndicatorService.initialize(conversationId).catch((error) => {
      console.error('Unable to initialize typing indicator:', error);
    });

    return () => {
      active = false;
      unsubscribeTyping();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      void typingIndicatorService.cleanup();
    };
  }, [conversationId, loadConversation, loadMessages, userId]);

  useEffect(() => {
    if (!conversationId || !userId) return;
    void Promise.all([loadConversation(), loadMessages()]).catch((error) => {
      console.error('Unable to refresh conversation:', error);
      setHasError(true);
    });
  }, [chatRevision, conversationId, loadConversation, loadMessages, userId]);

  useEffect(() => {
    if (!conversationId || !userId) return;
    void communicationService.markMessagesAsRead(conversationId).then((response) => {
      if (!response.success) {
        console.error('Unable to mark conversation messages as read:', response.error);
      }
    });
  }, [conversationId, chatRevision, userId]);

  const sendMessage = async () => {
    if (sending || !conversation || !userId || (!newMessage.trim() && attachments.length === 0)) return;

    if (newMessage.trim() || attachments.length > 0) {
      setSending(true);
      const messageText = newMessage.trim();
      const messageAttachments = [...attachments];
      const optimisticId = `pending:${Date.now()}`;
      const optimisticMessage: ChatMessage = {
        id: optimisticId,
        conversationId,
        senderId: userId,
        senderName: 'You',
        senderRole: role ?? 'consumer',
        message: messageText || 'Attachment',
        messageType: messageAttachments.some((attachment) => attachment.type === 'image')
          ? 'image'
          : 'text',
        timestamp: new Date().toISOString(),
        read: false,
        attachments: messageAttachments,
      };

      setMessages((current) => [...current, optimisticMessage]);
      setNewMessage('');
      setAttachments([]);
      setShowAttachmentUploader(false);

      try {
        const response = await communicationService.sendMessage(
          conversationId,
          messageText,
          optimisticMessage.messageType === 'image' ? 'image' : 'text',
          messageAttachments
        );
        if (!response.success || !response.data) {
          throw new Error(response.error || 'Unable to send message.');
        }
        const sentMessage = response.data;

        setMessages((current) =>
          current.map((item) => item.id === optimisticId ? sentMessage : item),
        );
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
      } catch (error) {
        console.error('Error sending message:', error);
        Alert.alert('Error', 'Failed to send message. Please try again.');
        setMessages((current) => current.filter((item) => item.id !== optimisticId));
        setNewMessage(messageText);
        setAttachments(messageAttachments);
      } finally {
        setSending(false);
      }
    }
  };

  const handleTyping = (text: string) => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (!text.trim()) {
      void typingIndicatorService.sendTypingIndicator(conversationId, false).catch((error) => {
        console.error('Unable to clear typing status:', error);
      });
      return;
    }

    void typingIndicatorService.sendTypingIndicator(conversationId, true).catch((error) => {
      console.error('Unable to send typing status:', error);
    });
    typingTimeoutRef.current = setTimeout(() => {
      void typingIndicatorService.sendTypingIndicator(conversationId, false).catch((error) => {
        console.error('Unable to clear typing status:', error);
      });
    }, 2000);
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isOwnMessage = item.senderId === userId;

    return (
      <View style={[
        styles.messageContainer,
        isOwnMessage ? styles.ownMessage : styles.otherMessage
      ]}>
        <View style={[
          styles.messageBubble,
          isOwnMessage ? styles.ownBubble : styles.otherBubble
        ]}>
          {!isOwnMessage && (
            <Text style={styles.senderName}>{item.senderName}</Text>
          )}
          {item.message && (
            <Text style={[
              styles.messageText,
              isOwnMessage ? styles.ownMessageText : styles.otherMessageText
            ]}>
              {item.message}
            </Text>
          )}

          {item.attachments && item.attachments.length > 0 && (
            <View style={styles.messageAttachments}>
              {item.attachments.map((attachment: { id: string; uri: string; name?: string; type?: 'image' | 'document' }) => (
                <View key={attachment.id} style={styles.messageAttachment}>
                  {attachment.type === 'image' ? (
                    <Image source={{ uri: attachment.uri }} style={messageImageStyle} resizeMode="cover" />
                  ) : (
                    <View style={styles.messageDocument}>
                      <Ionicons name="document" size={20} color="#4682B4" />
                      <Text style={styles.documentName} numberOfLines={1}>
                        {attachment.name || 'Attachment'}
                      </Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}

          <Text style={[
            styles.messageTime,
            isOwnMessage ? styles.ownMessageTime : styles.otherMessageTime
          ]}>
            {formatTime(item.timestamp)}
          </Text>
        </View>
      </View>
    );
  };

  const styles = getResponsiveStyles(screenData);

  if (loading || loadedForUserId !== userId) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading conversation...</Text>
      </View>
    );
  }

  if (!conversation) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.senderName}>Conversation unavailable</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.senderName}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>
            {conversation.participants.find((participant) => participant.userId !== userId)?.name || 'Chat'}
          </Text>
          <Text style={styles.headerSubtitle}>
            Order #{conversation.orderId}
          </Text>
        </View>

      </View>

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          hasError ? (
            <Text style={styles.typingText}>Messages could not be loaded.</Text>
          ) : undefined
        }
        ListFooterComponent={
          otherParticipantTyping ? (
            <View style={styles.typingIndicatorContainer}>
              <View style={styles.typingBubble}>
                <Text style={styles.typingText}>
                  Participant is typing
                </Text>
                <View style={styles.typingDots}>
                  <View style={styles.dot} />
                  <View style={styles.dot} />
                  <View style={styles.dot} />
                </View>
              </View>
            </View>
          ) : undefined
        }
      />

      {/* Attachment Uploader */}
      {showAttachmentUploader && (
        <View style={styles.attachmentSection}>
          <AttachmentUploader
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            maxAttachments={3}
            allowedTypes={['image', 'document']}
            maxFileSize={5}
            placeholder="Add images or documents"
            style={styles.chatAttachmentUploader}
          />
        </View>
      )}

      {/* Input Area */}
      <View style={styles.inputContainer}>
        <View style={styles.inputWrapper}>
          <TouchableOpacity
            style={styles.attachmentButton}
            onPress={() => setShowAttachmentUploader(!showAttachmentUploader)}
          >
            <Ionicons
              name={showAttachmentUploader ? "close" : "attach"}
              size={20}
              color="#4682B4"
            />
          </TouchableOpacity>

          <TextInput
            style={styles.textInput}
            value={newMessage}
            onChangeText={(text) => {
              setNewMessage(text);
              handleTyping(text);
            }}
            placeholder="Type a message..."
            placeholderTextColor="#999"
            multiline
            maxLength={500}
          />

          <TouchableOpacity
            style={[
              styles.sendButton,
              ((!newMessage.trim() && attachments.length === 0) || sending || !conversation) && styles.sendButtonDisabled
            ]}
            onPress={sendMessage}
            disabled={(!newMessage.trim() && attachments.length === 0) || sending || !conversation}
          >
            <Ionicons name="send" size={20} color="white" />
          </TouchableOpacity>
        </View>

        {attachments.length > 0 && (
          <Text style={styles.attachmentCount}>
            {attachments.length} attachment{attachments.length > 1 ? 's' : ''} selected
          </Text>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const getResponsiveStyles = (screenData: any) => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#f5f5f5',
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#667eea',
      paddingHorizontal: Math.max(16, width * 0.04),
      paddingTop: Math.max(50, height * 0.07),
      paddingBottom: 16,
    },
    backButton: {
      padding: 8,
    },
    headerInfo: {
      flex: 1,
      marginLeft: 12,
    },
    headerTitle: {
      fontSize: isTablet ? 18 : isSmallScreen ? 16 : 17,
      fontWeight: 'bold',
      color: '#fff',
    },
    headerSubtitle: {
      fontSize: isTablet ? 14 : isSmallScreen ? 12 : 13,
      color: 'rgba(255, 255, 255, 0.8)',
    },
    callButton: {
      padding: 8,
    },
    messagesList: {
      flex: 1,
    },
    messagesContent: {
      padding: Math.max(16, width * 0.04),
    },
    messageContainer: {
      marginVertical: 4,
    },
    ownMessage: {
      alignItems: 'flex-end',
    },
    otherMessage: {
      alignItems: 'flex-start',
    },
    messageBubble: {
      maxWidth: '80%',
      borderRadius: 16,
      padding: 12,
    },
    ownBubble: {
      backgroundColor: '#667eea',
    },
    otherBubble: {
      backgroundColor: '#fff',
      borderWidth: 1,
      borderColor: '#e0e0e0',
    },
    senderName: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      fontWeight: '600',
      color: '#666',
      marginBottom: 4,
    },
    messageText: {
      fontSize: isTablet ? 16 : isSmallScreen ? 14 : 15,
      lineHeight: 20,
    },
    ownMessageText: {
      color: '#fff',
    },
    otherMessageText: {
      color: '#333',
    },
    messageTime: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      marginTop: 4,
    },
    ownMessageTime: {
      color: 'rgba(255, 255, 255, 0.7)',
    },
    otherMessageTime: {
      color: '#999',
    },
    inputContainer: {
      flexDirection: 'column',
      backgroundColor: '#fff',
      paddingHorizontal: Math.max(16, width * 0.04),
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: '#e0e0e0',
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    textInput: {
      flex: 1,
      borderWidth: 1,
      borderColor: '#e0e0e0',
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 8,
      maxHeight: 100,
      fontSize: isTablet ? 16 : isSmallScreen ? 14 : 15,
    },
    sendButton: {
      backgroundColor: '#4682B4',
      borderRadius: 20,
      padding: 8,
      justifyContent: 'center',
      alignItems: 'center',
    },
    sendButtonDisabled: {
      backgroundColor: '#ccc',
    },
    attachmentButton: {
      padding: 8,
      marginRight: 8,
    },
    attachmentSection: {
      backgroundColor: 'white',
      padding: 15,
      borderTopWidth: 1,
      borderTopColor: '#eee',
    },
    chatAttachmentUploader: {
      marginVertical: 0,
    },
    attachmentCount: {
      fontSize: 12,
      color: '#4682B4',
      marginTop: 5,
      marginLeft: 40,
      fontFamily: 'Montserrat-Regular',
    },
    messageAttachments: {
      marginTop: 8,
      marginBottom: 4,
    },
    messageAttachment: {
      marginBottom: 8,
    },
    messageDocument: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(70, 130, 180, 0.1)',
      padding: 8,
      borderRadius: 8,
      maxWidth: 200,
    },
    documentName: {
      marginLeft: 8,
      fontSize: 12,
      color: '#4682B4',
      flex: 1,
      fontFamily: 'Montserrat-Regular',
    },
    typingIndicatorContainer: {
      paddingVertical: 8,
      paddingHorizontal: 16,
    },
    typingBubble: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#f0f0f0',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 16,
      alignSelf: 'flex-start',
    },
    typingText: {
      fontSize: 13,
      color: '#666',
      marginRight: 8,
      fontFamily: 'Montserrat-Regular',
    },
    typingDots: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#999',
    },
  });
};