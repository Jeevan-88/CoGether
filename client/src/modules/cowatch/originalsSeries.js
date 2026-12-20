// CoGether Originals — realistic human Hindi serial (Instagram drama style).
// "Aakhri Message": Aanya + Arjun + Maa. Season 1, 10 episodes, cliffhanger each.
// Full drama mix: romance, family, thriller, comedy, emotional, wedding, revenge, mystery.
// Dialogue Hindi first; captions/dubbing selector: Hindi, Telugu, Tamil, English.
// beat = speaker + {hi,en,te,ta}
export const ORIGINALS = {
  id: 'aakhri-message-s1',
  title: 'Aakhri Message',
  season: 'Season 1 · Ek Raat Ka Sach',
  tag: 'CoGether Original · Realistic human drama serial',
  hook: 'Ek message ne poori shaadi rok di. Sach kya hai?',
};
const B = (speaker, hi, en, te, ta) => ({ speaker, hi, en, te, ta });
const S = (scene) => `/cowatch/originals/scene-${scene}.webp`;
export const EPISODES = [
  { n:1, title:'Shaadi Ruk Gayi', genre:'Wedding · Shock', scene:S('wedding'), cliff:'Message bhejne wala… Arjun ka bhai nikla!',
    beats:[
      B('Maa','ये शादी नहीं होगी! पहले सच बताओ, आन्या!','This wedding will not happen! Tell the truth first, Aanya!','ఈ పెళ్లి జరగదు! ముందు నిజం చెప్పు, ఆన్యా!','இந்தத் திருமணம் நடக்காது! முதலில் உண்மையைச் சொல், ஆன்யா!'),
      B('Aanya','माँ, मैंने कुछ नहीं किया… ये message झूठा है!','Maa, I did nothing… this message is a lie!','అమ్మా, నేను ఏమీ చేయలేదు… ఈ మెసేజ్ అబద్ధం!','அம்மா, நான் எதுவும் செய்யவில்லை… இந்தச் செய்தி பொய்!'),
      B('Arjun','आन्या मेरी पत्नी है। कोई उसे हाथ नहीं लगाएगा।','Aanya is my wife. Nobody will touch her.','ఆన్యా నా భార్య. ఎవరూ ఆమెను తాకరు.','ஆன்யா என் மனைவி. யாரும் அவளைத் தொட மாட்டார்கள்.'),
      B('Maa','तो पूछो उससे — उस रात वो कहाँ थी?','Then ask her — where was she that night?','అయితే అడుగు — ఆ రాత్రి ఆమె ఎక్కడ ఉంది?','அப்படியானால் கேள் — அந்த இரவு அவள் எங்கே இருந்தாள்?'),
      B('Aanya','उस रात… मैं तुम्हारी जान बचा रही थी, अर्जुन।','That night… I was saving your life, Arjun.','ఆ రాత్రి… నీ ప్రాణం కాపాడుతున్నాను, అర్జున్.','அந்த இரவு… உன் உயிரைக் காப்பாற்றிக் கொண்டிருந்தேன், அர்ஜுன்.')] },
  { n:2, title:'Baarish Wali Raat', genre:'Romance · Rain', scene:S('rain'), cliff:'Phone mein dusra message aaya: “Kal subah, sab khatm.”',
    beats:[
      B('Aanya','अर्जुन, ये message देखो… कोई हमें देख रहा है।','Arjun, look at this message… someone is watching us.','అర్జున్, ఈ మెసేజ్ చూడు… ఎవరో మనల్ని చూస్తున్నారు.','அர்ஜுன், இந்தச் செய்தியைப் பார்… யாரோ நம்மைப் பார்க்கிறார்கள்.'),
      B('Arjun','डरो मत। मैं हूँ ना तुम्हारे साथ।','Do not be scared. I am with you.','భయపడకు. నేను నీతో ఉన్నాను.','பயப்படாதே. நான் உன்னுடன் இருக்கிறேன்.'),
      B('Aanya','तुम हर बार यही कहते हो… फिर चले जाते हो।','You say this every time… then you leave.','నువ్వు ప్రతిసారీ ఇదే చెప్తావు… తర్వాత వెళ్ళిపోతావు.','நீ ஒவ்வொரு முறையும் இதையே சொல்கிறாய்… பின் போய்விடுகிறாய்.'),
      B('Arjun','इस बार नहीं। कसम है मुझे।','Not this time. I swear.','ఈసారి కాదు. ప్రమాణం.','இந்த முறை இல்லை. சத்தியம்.'),
      B('Aanya','तो ये देखो… कल सुबह, सब खत्म।','Then look… tomorrow morning, everything ends.','అయితే చూడు… రేపు ఉదయం, అంతా ముగుస్తుంది.','அப்படியானால் பார்… நாளை காலை, எல்லாம் முடியும்.')] },
  { n:3, title:'Haveli Ka Raaz', genre:'Family · Mystery', scene:S('haveli'), cliff:'Maa ne kaha: “Aanya is ghar ki beti hai…”',
    beats:[
      B('Maa','इस हवेली में झूठ नहीं चलता, आन्या।','Lies do not work in this haveli, Aanya.','ఈ హవేలీలో అబద్ధాలు పనిచేయవు, ఆన్యా.','இந்த மாளிகையில் பொய் செல்லாது, ஆன்யா.'),
      B('Aanya','तो सच सुनने की हिम्मत भी रखिए, माँ।','Then have the courage to hear the truth, Maa.','అయితే నిజం వినే ధైర్యం కూడా ఉంచండి, అమ్మా.','அப்படியானால் உண்மையைக் கேட்கும் தைரியமும் வைத்திருங்கள், அம்மா.'),
      B('Arjun','माँ, आन्या ने कभी इस घर का बुरा नहीं चाहा।','Maa, Aanya never wished harm on this house.','అమ్మా, ఆన్యా ఈ ఇంటికి ఎప్పుడూ చెడు కోరలేదు.','அம்மா, ஆன்யா இந்த வீட்டிற்கு ஒருபோதும் தீங்கு நினைக்கவில்லை.'),
      B('Maa','तुम नहीं जानते… बीस साल पहले क्या हुआ था।','You do not know… what happened twenty years ago.','నీకు తెలియదు… ఇరవై ఏళ్ల క్రితం ఏమైందో.','உனக்குத் தெரியாது… இருபது ஆண்டுகளுக்கு முன் என்ன நடந்தது என்று.'),
      B('Maa','आन्या… इस घर की बेटी है।','Aanya… is this house’s daughter.','ఆన్యా… ఈ ఇంటి కూతురు.','ஆன்யா… இந்த வீட்டின் மகள்.')] },
  { n:4, title:'Hospital Mein Sach', genre:'Emotional · Hospital', scene:S('hospital'), cliff:'Doctor bola: “Report badli gayi thi.”',
    beats:[
      B('Aanya','माँ, आँखें खोलिए… मैं यहीं हूँ।','Maa, open your eyes… I am here.','అమ్మా, కళ్ళు తెరవండి… నేను ఇక్కడే ఉన్నాను.','அம்மா, கண்களைத் திறங்கள்… நான் இங்கேதான் இருக்கிறேன்.'),
      B('Maa','मुझे माफ़ कर दे, बेटी… मैंने तुझे पहचाना नहीं।','Forgive me, daughter… I did not recognise you.','నన్ను క్షమించు, బిడ్డా… నిన్ను గుర్తించలేదు.','என்னை மன்னித்துவிடு, மகளே… உன்னை அடையாளம் காணவில்லை.'),
      B('Arjun','माँ, ये सब किसने किया? नाम बताइए!','Maa, who did all this? Tell me the name!','అమ్మా, ఇదంతా ఎవరు చేశారు? పేరు చెప్పండి!','அம்மா, இதையெல்லாம் யார் செய்தார்கள்? பெயரைச் சொல்லுங்கள்!'),
      B('Aanya','पहले माँ को ठीक होने दो, अर्जुन।','Let Maa recover first, Arjun.','ముందు అమ్మ కోలుకోనివ్వు, అర్జున్.','முதலில் அம்மா குணமடையட்டும், அர்ஜுன்.'),
      B('Arjun','डॉक्टर ने कहा — रिपोर्ट बदली गई थी!','The doctor said — the report was changed!','డాక్టర్ చెప్పారు — రిపోర్ట్ మార్చబడింది!','மருத்துவர் சொன்னார் — அறிக்கை மாற்றப்பட்டிருந்தது!')] },
  { n:5, title:'Hasna Mana Hai?', genre:'Comedy · Family', scene:S('haveli'), cliff:'Hasne ke beech, purani photo gir gayi…',
    beats:[
      B('Arjun','माँ, आज आन्या ने खाना बनाया है। बचके रहना!','Maa, Aanya cooked today. Beware!','అమ్మా, ఈరోజు ఆన్యా వంట చేసింది. జాగ్రత్త!','அம்மா, இன்று ஆன்யா சமைத்தாள். கவனம்!'),
      B('Aanya','अर्जुन! तुमने तो तीन प्लेट खाई थीं!','Arjun! You ate three plates!','అర్జున్! నువ్వు మూడు ప్లేట్లు తిన్నావు!','அர்ஜுன்! நீ மூன்று தட்டுகள் சாப்பிட்டாய்!'),
      B('Maa','बच्चों, लड़ो मत… हँसो, घर में रौनक आएगी।','Children, do not fight… laugh, the house will shine.','పిల్లలూ, గొడవపడకండి… నవ్వండి, ఇంట్లో వెలుగు వస్తుంది.','பிள்ளைகளே, சண்டை போடாதீர்கள்… சிரியுங்கள், வீடு ஒளிரும்.'),
      B('Arjun','देखा माँ? आन्या हँसती है तो घर जगमगाता है।','See Maa? When Aanya laughs, the house glows.','చూశావా అమ్మా? ఆన్యా నవ్వితే ఇల్లు వెలిగిపోతుంది.','பார்த்தீர்களா அம்மா? ஆன்யா சிரித்தால் வீடு ஒளிர்கிறது.'),
      B('Aanya','ये फोटो… इसमें मेरे पापा क्यों हैं?','This photo… why is my father in it?','ఈ ఫోటో… ఇందులో మా నాన్న ఎందుకు ఉన్నారు?','இந்தப் புகைப்படம்… இதில் என் அப்பா ஏன் இருக்கிறார்?')] },
  { n:6, title:'Badla', genre:'Revenge · Thriller', scene:S('rain'), cliff:'Aanya ne kaha: “Ab khel mera hoga.”',
    beats:[
      B('Aanya','जिसने मेरा घर तोड़ा, वो अब नहीं बचेगा।','Whoever broke my home will not escape now.','నా ఇంటిని పగలగొట్టినవాడు ఇక తప్పించుకోడు.','என் வீட்டை உடைத்தவன் இனி தப்ப மாட்டான்.'),
      B('Arjun','आन्या, बदला तुम्हें भी जला देगा।','Aanya, revenge will burn you too.','ఆన్యా, ప్రతీకారం నిన్నూ కాల్చేస్తుంది.','ஆன்யா, பழிவாங்கல் உன்னையும் எரித்துவிடும்.'),
      B('Aanya','मैं पहले ही जल चुकी हूँ, अर्जुन।','I have already burned, Arjun.','నేను ఇప్పటికే కాలిపోయాను, అర్జున్.','நான் ஏற்கனவே எரிந்துவிட்டேன், அர்ஜுன்.'),
      B('Arjun','तो मैं तुम्हारी ढाल बनूँगा।','Then I will be your shield.','అయితే నేను నీ డాలు అవుతాను.','அப்படியானால் நான் உன் கேடயமாக இருப்பேன்.'),
      B('Aanya','अब खेल मेरा होगा।','Now the game will be mine.','ఇక ఆట నాదే.','இனி ஆட்டம் என்னுடையது.')] },
  { n:7, title:'Jhoothi Kasam', genre:'Romance · Betrayal', scene:S('wedding'), cliff:'Arjun ke phone mein wahi number tha!',
    beats:[
      B('Aanya','तुमने कसम खाई थी, अर्जुन… फिर झूठ क्यों?','You swore, Arjun… then why the lie?','నువ్వు ప్రమాణం చేశావు, అర్జున్… మరి అబద్ధం ఎందుకు?','நீ சத்தியம் செய்தாய், அர்ஜுன்… பின் ஏன் பொய்?'),
      B('Arjun','मैं तुम्हें बचाना चाहता था, आन्या।','I wanted to protect you, Aanya.','నేను నిన్ను కాపాడాలనుకున్నాను, ఆన్యా.','நான் உன்னைப் பாதுகாக்க விரும்பினேன், ஆன்யா.'),
      B('Maa','बेटा, सच छुपाना भी झूठ होता है।','Son, hiding the truth is also a lie.','బాబూ, నిజం దాచడం కూడా అబద్ధమే.','மகனே, உண்மையை மறைப்பதும் பொய்தான்.'),
      B('Aanya','तो सच बोलो — उस रात तुम कहाँ थे?','Then tell the truth — where were you that night?','అయితే నిజం చెప్పు — ఆ రాత్రి నువ్వు ఎక్కడ ఉన్నావు?','அப்படியானால் உண்மையைச் சொல் — அந்த இரவு நீ எங்கே இருந்தாய்?'),
      B('Arjun','मैं… उसी के साथ था जिसने message भेजा।','I… was with the one who sent the message.','నేను… మెసేజ్ పంపినవాడితోనే ఉన్నాను.','நான்… செய்தி அனுப்பியவனுடன்தான் இருந்தேன்.')] },
  { n:8, title:'Maa Ka Faisla', genre:'Family · Emotional', scene:S('hospital'), cliff:'Maa ne will badal di — sabke saamne!',
    beats:[
      B('Maa','आज मैं अपना फैसला सुनाऊँगी।','Today I will announce my decision.','ఈరోజు నా నిర్ణయం చెప్తాను.','இன்று நான் என் முடிவை அறிவிப்பேன்.'),
      B('Aanya','माँ, पहले आपकी तबीयत…','Maa, your health first…','అమ్మా, ముందు మీ ఆరోగ్యం…','அம்மா, முதலில் உங்கள் உடல்நலம்…'),
      B('Maa','नहीं बेटी। सच का वक़्त आ गया है।','No daughter. The time for truth has come.','కాదు బిడ్డా. నిజం చెప్పే సమయం వచ్చింది.','இல்லை மகளே. உண்மைக்கான நேரம் வந்துவிட்டது.'),
      B('Arjun','माँ, जो भी फैसला हो, हम साथ हैं।','Maa, whatever the decision, we are together.','అమ్మా, నిర్ణయం ఏదైనా, మేము కలిసే ఉన్నాం.','அம்மா, முடிவு எதுவாக இருந்தாலும், நாங்கள் ஒன்றாக இருக்கிறோம்.'),
      B('Maa','हवेली अब आन्या के नाम होगी।','The haveli will now be in Aanya’s name.','హవేలీ ఇక ఆన్యా పేరు మీద ఉంటుంది.','மாளிகை இனி ஆன்யாவின் பெயரில் இருக்கும்.')] },
  { n:9, title:'Aakhri Saboot', genre:'Thriller · Mystery', scene:S('rain'), cliff:'Recording chali — awaaz Maa ki thi!',
    beats:[
      B('Aanya','ये recording सुनो, अर्जुन। यही सबूत है।','Listen to this recording, Arjun. This is the proof.','ఈ రికార్డింగ్ విను, అర్జున్. ఇదే సాక్ష్యం.','இந்தப் பதிவைக் கேள், அர்ஜுன். இதுதான் சான்று.'),
      B('Arjun','ये आवाज़… ये तो जानी-पहचानी है।','This voice… it sounds familiar.','ఈ గొంతు… తెలిసినదిలా ఉంది.','இந்தக் குரல்… பழக்கமானதாக இருக்கிறது.'),
      B('Aanya','हाँ। और नाम सुनकर तुम टूट जाओगे।','Yes. And the name will break you.','అవును. పేరు వింటే నువ్వు కూలిపోతావు.','ஆம். பெயரைக் கேட்டால் நீ உடைந்துவிடுவாய்.'),
      B('Arjun','बताओ आन्या, कौन है वो?','Tell me Aanya, who is it?','చెప్పు ఆన్యా, ఎవరు అతను?','சொல் ஆன்யா, யார் அவன்?'),
      B('Aanya','आवाज़… माँ की है।','The voice… is Maa’s.','గొంతు… అమ్మదే.','குரல்… அம்மாவுடையது.')] },
  { n:10, title:'Sach Ya Shaadi?', genre:'Finale · Wedding Drama', scene:S('wedding'), cliff:'Season 2: Maa ka dusra beta laut aaya!',
    beats:[
      B('Maa','आन्या, क्या तुम इस घर को माफ़ करोगी?','Aanya, will you forgive this house?','ఆన్యా, ఈ ఇంటిని క్షమిస్తావా?','ஆன்யா, இந்த வீட்டை மன்னிப்பாயா?'),
      B('Aanya','माफ़ी सच से मिलती है, माँ। झूठ से नहीं।','Forgiveness comes from truth, Maa. Not lies.','క్షమాపణ నిజం వల్ల వస్తుంది, అమ్మా. అబద్ధం వల్ల కాదు.','மன்னிப்பு உண்மையால் வருகிறது, அம்மா. பொய்யால் அல்ல.'),
      B('Arjun','आज से कोई राज़ नहीं। वादा है।','No secrets from today. I promise.','ఈరోజు నుంచి రహస్యాలు లేవు. వాగ్దానం.','இன்றிலிருந்து ரகசியங்கள் இல்லை. வாக்குறுதி.'),
      B('Aanya','तो फिर से शुरू करते हैं… सच्चे दिल से।','Then let us start again… with a true heart.','అయితే మళ్ళీ మొదలుపెడదాం… నిజమైన మనసుతో.','அப்படியானால் மீண்டும் தொடங்குவோம்… உண்மையான இதயத்துடன்.'),
      B('Maa','रुको! दरवाज़े पर कौन है…?','Wait! Who is at the door…?','ఆగు! తలుపు దగ్గర ఎవరు…?','நில்! கதவில் யார்…?')] },
];
export const EP_SECONDS = 50;
export const beatAt = (t) => Math.min(4, Math.floor(t / (EP_SECONDS / 5)));

// --- Animated-video layer: real motion clips + emotion direction ---
// Each scene has a generated realistic motion clip (same cast/clothes as the
// still): speaking lip movement, expression shifts, camera push-in.
export const clipFor = (scene) => scene.replace('scene-', 'clip-').replace('.webp', '.mp4');
// Emotion per dialogue beat (episode x beat) drives voice, grade, camera, score.
export const EMOTIONS = [
  ['anger', 'pleading', 'firm', 'anger', 'shock'],
  ['fear', 'love', 'grief', 'firm', 'shock'],
  ['anger', 'resolve', 'firm', 'mystery', 'shock'],
  ['pleading', 'grief', 'anger', 'love', 'shock'],
  ['comedy', 'comedy', 'love', 'love', 'shock'],
  ['revenge', 'pleading', 'grief', 'firm', 'resolve'],
  ['grief', 'pleading', 'firm', 'anger', 'shock'],
  ['firm', 'pleading', 'resolve', 'love', 'shock'],
  ['resolve', 'mystery', 'grief', 'anger', 'shock'],
  ['pleading', 'resolve', 'firm', 'love', 'shock'],
];
export const emotionAt = (epIndex, beat) => EMOTIONS[epIndex]?.[beat] || 'firm';
// Voice direction: speaker base + emotion pitch/pace/volume (device dubbing).
const SPEAKER_PITCH = { Aanya: 1.14, Arjun: 0.8, Maa: 0.94 };
const EMOTION_VOICE = {
  anger: { pitch: 1.18, rate: 1.08, volume: 1 }, pleading: { pitch: 1.22, rate: 0.9, volume: 0.95 },
  firm: { pitch: 0.92, rate: 0.94, volume: 1 }, shock: { pitch: 1.3, rate: 0.86, volume: 1 },
  fear: { pitch: 1.26, rate: 1.04, volume: 0.9 }, love: { pitch: 1.05, rate: 0.88, volume: 0.85 },
  grief: { pitch: 0.9, rate: 0.8, volume: 0.85 }, resolve: { pitch: 0.96, rate: 0.92, volume: 1 },
  mystery: { pitch: 0.88, rate: 0.84, volume: 0.9 }, comedy: { pitch: 1.2, rate: 1.1, volume: 1 },
  revenge: { pitch: 0.9, rate: 0.9, volume: 1 }, forgiveness: { pitch: 1.02, rate: 0.86, volume: 0.9 },
};
export const voiceProfile = (speaker, emotion) => {
  const e = EMOTION_VOICE[emotion] || EMOTION_VOICE.firm;
  return { pitch: Math.min(2, (SPEAKER_PITCH[speaker] || 1) * e.pitch), rate: e.rate, volume: e.volume };
};
// Cinematic colour grade + motion speed per emotion.
export const EMOTION_GRADE = {
  anger: 'saturate(1.25) contrast(1.12)', pleading: 'saturate(1.05) brightness(1.02)',
  firm: 'saturate(1.1) contrast(1.06)', shock: 'saturate(0.82) contrast(1.18) brightness(1.05)',
  fear: 'saturate(0.85) contrast(1.1) hue-rotate(-8deg)', love: 'saturate(1.18) brightness(1.06) sepia(0.12)',
  grief: 'saturate(0.72) brightness(0.96)', resolve: 'saturate(1.15) contrast(1.1)',
  mystery: 'saturate(0.8) contrast(1.14) brightness(0.94)', comedy: 'saturate(1.3) brightness(1.08)',
  revenge: 'saturate(1.2) contrast(1.16) hue-rotate(-6deg)', forgiveness: 'saturate(1.08) brightness(1.05) sepia(0.08)',
};
export const EMOTION_SPEED = { grief: 0.82, love: 0.88, pleading: 0.9, shock: 0.78, mystery: 0.85, anger: 1.08, comedy: 1.05, revenge: 0.92 };
