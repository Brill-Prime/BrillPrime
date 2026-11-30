import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

const clubs = [
  { name: 'Arsenal', emoji: '🔴' }, { name: 'Chelsea', emoji: '🔵' },
  { name: 'Liverpool', emoji: '🔴' }, { name: 'Manchester City', emoji: '🩵' },
  { name: 'Manchester United', emoji: '🔴' }, { name: 'Tottenham Hotspur', emoji: '⚪' },
  { name: 'Newcastle United', emoji: '⚫' }, { name: 'Aston Villa', emoji: '🟣' },
  { name: 'Real Madrid', emoji: '⚪' }, { name: 'Barcelona', emoji: '🔵' },
  { name: 'Bayern Munich', emoji: '🔴' }, { name: 'Other club', emoji: '⚽' },
];
export default function ClubSelectionScreen() {
  const [selected, setSelected] = useState<string | null>(null);
  return <SafeAreaView style={styles.safe}><StatusBar style="light" />
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.brand}>TOUCHLINE <Text style={{color:'#F4C430'}}>TROLLS</Text></Text>
      <Text style={styles.kicker}>FIRST THINGS FIRST</Text>
      <Text style={styles.title}>Which club do{"\n"}you rep?</Text>
      <Text style={styles.subtitle}>Pick your team to personalise your banter feed and club scoreboard.</Text>
      <View style={styles.grid}>{clubs.map(club=><Pressable key={club.name} onPress={()=>setSelected(club.name)} style={[styles.club,selected===club.name&&styles.chosen]}><Text style={styles.emoji}>{club.emoji}</Text><Text style={[styles.clubName,selected===club.name&&{color:'#F4C430'}]}>{club.name}</Text>{selected===club.name&&<Text style={styles.check}>✓</Text>}</Pressable>)}</View>
      <Pressable disabled={!selected} style={[styles.button,!selected&&styles.disabled]} onPress={()=>{}}><Text style={styles.buttonText}>{selected?'CONTINUE • '+selected.toUpperCase():'SELECT A CLUB'}</Text></Pressable>
      <Text style={styles.note}>Club selection can be changed later. Banter is about football—not targeting people.</Text>
    </ScrollView>
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:'#101828'},container:{padding:22,paddingBottom:30},brand:{color:'#fff',fontSize:16,fontWeight:'900',letterSpacing:1,marginBottom:44},kicker:{color:'#F4C430',fontWeight:'800',letterSpacing:2,fontSize:12},title:{color:'#fff',fontSize:36,fontWeight:'900',lineHeight:42,marginTop:12},subtitle:{color:'#AAB4C5',fontSize:15,lineHeight:23,marginTop:14,marginBottom:26},grid:{flexDirection:'row',flexWrap:'wrap',gap:12},club:{width:'47%',minHeight:94,backgroundColor:'#1D2939',borderRadius:16,padding:14,borderWidth:1,borderColor:'#344054',justifyContent:'center'},chosen:{borderColor:'#F4C430',backgroundColor:'#293341'},emoji:{fontSize:24,marginBottom:8},clubName:{color:'#fff',fontWeight:'700'},check:{position:'absolute',top:12,right:12,color:'#F4C430',fontWeight:'900'},button:{backgroundColor:'#F4C430',borderRadius:30,alignItems:'center',padding:16,marginTop:28},disabled:{opacity:.45},buttonText:{color:'#101828',fontWeight:'900',letterSpacing:1},note:{color:'#667085',fontSize:12,lineHeight:18,textAlign:'center',marginTop:18}});
