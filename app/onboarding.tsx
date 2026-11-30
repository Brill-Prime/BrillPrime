import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';

const SLIDES = [
  { kicker: 'THE TERRACE, ONLINE', title: 'Football is better\nwith banter.', description: 'A home for fans to joke, react, post memes and rep their club—without taking it personal.', mark: '⚽' },
  { kicker: 'REP YOUR BADGE', title: 'Your club.\nYour people.', description: 'Pick your team, find fellow supporters and bring your club pride into every conversation.', mark: '🏟️' },
  { kicker: 'LET THE SCOREBOARD TALK', title: 'Banter. Points.\nBragging rights.', description: 'Join matchday challenges, share football memes and climb the community leaderboard.', mark: '🏆' },
];
const BG = '#101828', YELLOW = '#F4C430', MUTED = '#AAB4C5';

export default function OnboardingScreen() {
  const [index, setIndex] = useState(0);
  const { width } = useWindowDimensions();
  const fade = useRef(new Animated.Value(1)).current;
  const router = useRouter();
  const slide = SLIDES[index]!;
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }).start();
  }, [index, fade]);
  const next = () => index === SLIDES.length - 1 ? router.push('/club-selection') : setIndex(index + 1);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.top}><Text style={styles.brand}>TOUCHLINE <Text style={{ color: YELLOW }}>TROLLS</Text></Text><Text style={styles.skip} onPress={() => router.push('/club-selection')}>SKIP</Text></View>
      <Animated.View style={[styles.content, { opacity: fade, width: Math.min(width - 40, 480) }]}>
        <View style={styles.illustration}><Text style={styles.symbol}>{slide.mark}</Text><View style={styles.orbit} /><Text style={styles.stamp}>MATCHDAY{index === 2 ? ' • ' + 'POINTS' : ''}</Text></View>
        <Text style={styles.kicker}>{slide.kicker}</Text><Text style={styles.title}>{slide.title}</Text><Text style={styles.description}>{slide.description}</Text>
      </Animated.View>
      <View style={styles.footer}><View style={styles.dots}>{SLIDES.map((s,i)=><View key={s.kicker} style={[styles.dot,i===index&&styles.active]} />)}</View><Pressable onPress={next} style={({pressed})=>[styles.button,pressed&&{opacity:.8}]}><Text style={styles.buttonText}>{index===2?'GET STARTED':'NEXT  →'}</Text></Pressable></View>
    </SafeAreaView>
  );
}
const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:BG,paddingHorizontal:22},
  top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:18},
  brand:{color:'#fff',fontSize:16,fontWeight:'900',letterSpacing:1},skip:{color:MUTED,fontWeight:'700',letterSpacing:1},
  content:{flex:1,alignSelf:'center',justifyContent:'center',alignItems:'center',paddingBottom:24},
  illustration:{width:240,height:240,borderRadius:28,backgroundColor:'#1D2939',alignItems:'center',justifyContent:'center',marginBottom:38,overflow:'hidden'},
  symbol:{fontSize:92},orbit:{position:'absolute',width:190,height:190,borderRadius:95,borderWidth:1,borderColor:'#334155',top:25},
  stamp:{position:'absolute',bottom:16,color:YELLOW,fontWeight:'900',letterSpacing:2,fontSize:11},
  kicker:{color:YELLOW,fontSize:12,fontWeight:'800',letterSpacing:2,marginBottom:16,textAlign:'center'},
  title:{color:'#fff',fontSize:34,fontWeight:'900',lineHeight:40,textAlign:'center',marginBottom:16},
  description:{color:MUTED,fontSize:15,lineHeight:24,textAlign:'center',maxWidth:340},
  footer:{paddingBottom:20,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  dots:{flexDirection:'row',gap:8},dot:{width:8,height:8,borderRadius:4,backgroundColor:'#344054'},active:{width:24,backgroundColor:YELLOW},
  button:{backgroundColor:YELLOW,borderRadius:30,paddingHorizontal:24,paddingVertical:16},buttonText:{color:BG,fontWeight:'900',letterSpacing:1},
});