// CoGether Originals — our own creation. Sticku (stickman) + Milo (cat),
// Season 1 "The Big Stone": 10 animated episodes rendered live in 3D.
// Captions/dubbing text in English, Telugu, Hindi, Tamil for every beat.
// beat = [english, telugu, hindi, tamil]
export const ORIGINALS = {
  id: 'sticku-milo-big-stone',
  title: 'Sticku & Milo',
  season: 'Season 1 · The Big Stone',
  tag: 'CoGether Original · 3D animal + stickman serial',
  hook: 'A big stone fell in the village. It is not a stone.',
};
const B = (en, te, hi, ta) => ({ en, te, hi, ta });
export const EPISODES = [
  { n: 1, title: 'The Stone That Fell', guest: 'dog', mood: 'day', sky: 0x87ceeb, ground: 0x58a447, prop: 'stone',
    cliff: 'At night, the stone opened one eye…',
    beats: [
      B('Sticku and Milo were playing near the mango tree.', 'స్టిక్కు, మిలో మామిడి చెట్టు దగ్గర ఆడుకుంటున్నారు.', 'स्टिकू और मिलो आम के पेड़ के पास खेल रहे थे।', 'ஸ்டிக்குவும் மிலோவும் மாமரத்தின் அருகில் விளையாடினர்.'),
      B('BOOM! A big stone fell from the sky!', 'ధాం! ఆకాశం నుంచి పెద్ద రాయి పడింది!', 'धमाका! आसमान से एक बड़ा पत्थर गिरा!', 'டமார்! வானத்திலிருந்து பெரிய கல் விழுந்தது!'),
      B('Milo touched it. It was warm… like a heartbeat.', 'మిలో తాకింది. అది వెచ్చగా ఉంది… గుండె చప్పుడులా.', 'मिलो ने छुआ। वह गर्म था… दिल की धड़कन जैसा।', 'மிலோ தொட்டது. அது சூடாக இருந்தது… இதயத் துடிப்பு போல.'),
      B('“Don’t tell anyone,” whispered Sticku.', '“ఎవరికీ చెప్పకు,” అని స్టిక్కు గుసగుసలాడాడు.', '“किसी को मत बताना,” स्टिकू फुसफुसाया।', '“யாரிடமும் சொல்லாதே,” ஸ்டிக்கு முணுமுணுத்தான்.'),
      B('That night… the stone opened one eye.', 'ఆ రాత్రి… రాయి ఒక కన్ను తెరిచింది.', 'उस रात… पत्थर ने एक आँख खोली।', 'அந்த இரவு… கல் ஒரு கண்ணைத் திறந்தது.')] },
  { n: 2, title: 'Glowing Paw Prints', guest: 'dog', mood: 'night', sky: 0x141b3d, ground: 0x2c5f3a, prop: 'prints',
    cliff: 'The paw prints led to Sticku’s own house!',
    beats: [
      B('Morning. Glowing paw prints circled the stone.', 'ఉదయం. మెరిసే పాదముద్రలు రాయి చుట్టూ ఉన్నాయి.', 'सुबह। चमकते पंजों के निशान पत्थर के चारों ओर थे।', 'காலை. ஒளிரும் பாதச் சுவடுகள் கல்லைச் சுற்றி இருந்தன.'),
      B('“Milo, did you walk in your sleep?”', '“మిలో, నిద్రలో నడిచావా?”', '“मिलो, क्या तुम नींद में चले?”', '“மிலோ, தூக்கத்தில் நடந்தாயா?”'),
      B('Milo shook his head. His paws were clean.', 'మిలో తల ఊపాడు. అతని పాదాలు శుభ్రంగా ఉన్నాయి.', 'मिलो ने सिर हिलाया। उसके पंजे साफ़ थे।', 'மிலோ தலையசைத்தது. அதன் பாதங்கள் சுத்தமாக இருந்தன.'),
      B('They followed the prints, step by step…', 'వాళ్లు ముద్రలను అడుగడుగునా అనుసరించారు…', 'वे निशानों के पीछे कदम-कदम चले…', 'அவர்கள் சுவடுகளைப் பின்தொடர்ந்தனர்…'),
      B('The prints stopped at Sticku’s door!', 'ముద్రలు స్టిక్కు ఇంటి తలుపు దగ్గర ఆగాయి!', 'निशान स्टिकू के दरवाज़े पर रुके!', 'சுவடுகள் ஸ்டிக்குவின் கதவில் நின்றன!')] },
  { n: 3, title: 'The Stone Speaks', guest: 'monkey', mood: 'dawn', sky: 0xffb36b, ground: 0x5da24e, prop: 'stone',
    cliff: 'It said one word: “MOTHER.”',
    beats: [
      B('A monkey stole Milo’s banana. Chase!', 'కోతి మిలో అరటిపండు దొంగిలించింది. పట్టుకో!', 'बंदर ने मिलो का केला चुराया। पकड़ो!', 'குரங்கு மிலோவின் வாழைப்பழத்தைத் திருடியது. பிடி!'),
      B('They crashed near the big stone.', 'వాళ్లు పెద్ద రాయి దగ్గర పడ్డారు.', 'वे बड़े पत्थर के पास गिरे।', 'அவர்கள் பெரிய கல்லருகே விழுந்தனர்.'),
      B('The stone hummed a soft, sad song.', 'రాయి మెల్లగా విచార గీతం పాడింది.', 'पत्थर ने धीरे से उदास गीत गुनगुनाया।', 'கல் மெதுவாக சோகப் பாடல் பாடியது.'),
      B('Milo put his ear on it. “It’s crying.”', 'మిలో చెవి పెట్టాడు. “అది ఏడుస్తోంది.”', 'मिलो ने कान लगाया। “यह रो रहा है।”', 'மிலோ காது வைத்தது. “அது அழுகிறது.”'),
      B('Then it spoke one word: “MOTHER.”', 'అప్పుడు అది ఒక్క మాట చెప్పింది: “అమ్మ.”', 'फिर वह बोला एक शब्द: “माँ।”', 'பின் அது ஒரு சொல் சொன்னது: “அம்மா.”')] },
  { n: 4, title: 'River in Trouble', guest: 'dog', mood: 'rain', sky: 0x5a6b7d, ground: 0x3f7a45, prop: 'river',
    cliff: 'The stone rolled by itself — toward the flood!',
    beats: [
      B('Rain! Rain! The river rose fast.', 'వాన! వాన! నది వేగంగా పెరిగింది.', 'बारिश! बारिश! नदी तेज़ी से बढ़ी।', 'மழை! மழை! ஆறு வேகமாக உயர்ந்தது.'),
      B('A puppy was stuck on a rock.', 'కుక్కపిల్ల రాయిపై చిక్కుకుంది.', 'एक पिल्ला चट्टान पर फँसा था।', 'ஒரு நாய்க்குட்டி பாறையில் மாட்டியது.'),
      B('Sticku tied a rope. Milo held tight.', 'స్టిక్కు తాడు కట్టాడు. మిలో గట్టిగా పట్టుకున్నాడు.', 'स्टिकू ने रस्सी बाँधी। मिलो ने कसकर पकड़ा।', 'ஸ்டிக்கு கயிறு கட்டினான். மிலோ இறுக்கமாகப் பிடித்தது.'),
      B('The rope slipped… they were falling!', 'తాడు జారింది… వాళ్లు పడిపోతున్నారు!', 'रस्सी फिसली… वे गिर रहे थे!', 'கயிறு நழுவியது… அவர்கள் விழுந்தனர்!'),
      B('The big stone rolled by itself — and stopped the flood!', 'పెద్ద రాయి తనంతట తానే దొర్లి వరదను ఆపింది!', 'बड़ा पत्थर खुद लुढ़का — और बाढ़ रोक दी!', 'பெரிய கல் தானாக உருண்டு வெள்ளத்தைத் தடுத்தது!')] },
  { n: 5, title: 'Monkey King’s Challenge', guest: 'monkey', mood: 'day', sky: 0x7fd4ff, ground: 0x63b04f, prop: 'tree',
    cliff: 'The Monkey King bowed to the stone!',
    beats: [
      B('“Race me to the top!” laughed Monkey King.', '“పైకి పరుగు పోటీ!” అని కోతి రాజు నవ్వాడు.', '“ऊपर तक दौड़ लगाओ!” बंदर राजा हँसा।', '“மேலே ஓடிப் போட்டி!” குரங்கு ராஜா சிரித்தான்.'),
      B('Sticku climbed. Milo climbed faster.', 'స్టిక్కు ఎక్కాడు. మిలో ఇంకా వేగంగా ఎక్కాడు.', 'स्टिकू चढ़ा। मिलो और तेज़ चढ़ा।', 'ஸ்டிக்கு ஏறினான். மிலோ வேகமாக ஏறியது.'),
      B('At the top, they saw the whole village.', 'పైన నుంచి ఊరంతా కనిపించింది.', 'ऊपर से पूरा गाँव दिखा।', 'மேலிருந்து முழு கிராமமும் தெரிந்தது.'),
      B('“That stone,” said Monkey King, “is older than my grandfather.”', '“ఆ రాయి నా తాతకంటే పాతది,” అన్నాడు కోతి రాజు.', '“वह पत्थर मेरे दादा से भी पुराना है,” बंदर राजा बोला।', '“அந்தக் கல் என் தாத்தாவை விடப் பழமையானது,” என்றான் குரங்கு ராஜா.'),
      B('Then the Monkey King bowed to the stone!', 'అప్పుడు కోతి రాజు రాయికి నమస్కరించాడు!', 'फिर बंदर राजा ने पत्थर को प्रणाम किया!', 'பின் குரங்கு ராஜா கல்லை வணங்கினான்!')] },
  { n: 6, title: 'Thieves at Midnight', guest: 'dog', mood: 'night', sky: 0x10142e, ground: 0x275434, prop: 'stone',
    cliff: 'The thieves ran. But one dropped a map…',
    beats: [
      B('Midnight. Two thieves came for the stone.', 'అర్ధరాత్రి. ఇద్దరు దొంగలు రాయి కోసం వచ్చారు.', 'आधी रात। दो चोर पत्थर के लिए आए।', 'நள்ளிரவு. இரு திருடர்கள் கல்லுக்காக வந்தனர்.'),
      B('“It must be full of gold!” they whispered.', '“దీని నిండా బంగారం ఉండాలి!” అని గుసగుసలాడారు.', '“इसमें सोना भरा होगा!” वे फुसफुसाए।', '“இதில் தங்கம் நிறைந்திருக்கும்!” முணுமுணுத்தனர்.'),
      B('Milo jumped. Sticku banged a drum. DHUM DHUM!', 'మిలో దూకాడు. స్టిక్కు డోలు కొట్టాడు. ఢం ఢం!', 'मिलो कूदा। स्टिकू ने ढोल बजाया। धम धम!', 'மிலோ குதித்தது. ஸ்டிக்கு மேளம் அடித்தான். டும் டும்!'),
      B('The stone glowed red. The thieves ran!', 'రాయి ఎర్రగా మెరిసింది. దొంగలు పారిపోయారు!', 'पत्थर लाल चमका। चोर भाग गए!', 'கல் சிவப்பாக ஒளிர்ந்தது. திருடர்கள் ஓடினர்!'),
      B('But one thief dropped a map… of the stone.', 'కానీ ఒక దొంగ రాయి పటం వదిలేశాడు…', 'लेकिन एक चोर पत्थर का नक्शा गिरा गया…', 'ஆனால் ஒரு திருடன் கல்லின் வரைபடத்தை விட்டான்…')] },
  { n: 7, title: 'The Crack', guest: 'monkey', mood: 'dawn', sky: 0xffc98a, ground: 0x5da24e, prop: 'crack',
    cliff: 'Inside the crack… something moved!',
    beats: [
      B('The map showed a line on the stone.', 'పటంలో రాయిపై ఒక గీత ఉంది.', 'नक्शे में पत्थर पर एक रेखा थी।', 'வரைபடத்தில் கல்லில் ஒரு கோடு இருந்தது.'),
      B('Sticku followed it with his finger.', 'స్టిక్కు వేలితో దాన్ని అనుసరించాడు.', 'स्टिकू ने उँगली से उसे खोजा।', 'ஸ்டிக்கு விரலால் அதைத் தொடர்ந்தான்.'),
      B('CRACK! A line opened like a smile.', 'టప్! ఒక గీత నవ్వులా తెరుచుకుంది.', 'चट! एक रेखा मुस्कान जैसी खुली।', 'பட்! ஒரு கோடு புன்னகை போலத் திறந்தது.'),
      B('Warm light came out. Milo purred.', 'వెచ్చని వెలుగు వచ్చింది. మిలో గురగురలాడాడు.', 'गर्म रोशनी निकली। मिलो गुर्राया खुशी से।', 'சூடான ஒளி வந்தது. மிலோ மகிழ்ந்தது.'),
      B('Inside the crack… something moved!', 'పగులు లోపల… ఏదో కదిలింది!', 'दरार के अंदर… कुछ हिला!', 'விரிசலுக்குள்… ஏதோ அசைந்தது!')] },
  { n: 8, title: 'A Baby Inside', guest: 'elephant', mood: 'day', sky: 0x8fd8ff, ground: 0x5da24e, prop: 'egg',
    cliff: 'The baby elephant said: “Mama is coming.”',
    beats: [
      B('The stone opened like an egg!', 'రాయి గుడ్డులా తెరుచుకుంది!', 'पत्थर अंडे जैसा खुला!', 'கல் முட்டை போலத் திறந்தது!'),
      B('Inside was a tiny baby elephant!', 'లోపల చిన్న ఏనుగు పిల్ల ఉంది!', 'अंदर एक छोटा हाथी का बच्चा था!', 'உள்ளே சிறிய யானைக் குட்டி இருந்தது!'),
      B('“The stone was never a stone. It was a cradle,” said Sticku.', '“రాయి రాయి కాదు. అది ఊయల,” అన్నాడు స్టిక్కు.', '“पत्थर पत्थर नहीं था। वह पालना था,” स्टिकू बोला।', '“கல் கல் அல்ல. அது தொட்டில்,” என்றான் ஸ்டிக்கு.'),
      B('Milo gave the baby a mango. Best friends!', 'మిలో పిల్లకు మామిడి ఇచ్చాడు. మంచి స్నేహితులు!', 'मिलो ने बच्चे को आम दिया। पक्के दोस्त!', 'மிலோ குட்டிக்கு மாம்பழம் கொடுத்தது. நல்ல நண்பர்கள்!'),
      B('The baby looked at the sky: “Mama is coming.”', 'పిల్ల ఆకాశం చూసింది: “అమ్మ వస్తోంది.”', 'बच्चे ने आसमान देखा: “माँ आ रही है।”', 'குட்டி வானைப் பார்த்தது: “அம்மா வருகிறாள்.”')] },
  { n: 9, title: 'The Village Stands Together', guest: 'elephant', mood: 'rain', sky: 0x4d5f73, ground: 0x3f7a45, prop: 'river',
    cliff: 'From the clouds… a giant shadow fell!',
    beats: [
      B('The biggest rain of the year came.', 'ఏడాదిలోనే పెద్ద వాన వచ్చింది.', 'साल की सबसे बड़ी बारिश आई।', 'ஆண்டின் மிகப் பெரிய மழை வந்தது.'),
      B('“Protect the baby!” shouted Sticku.', '“పిల్లను కాపాడండి!” అని స్టిక్కు అరిచాడు.', '“बच्चे को बचाओ!” स्टिकू चिल्लाया।', '“குட்டியைக் காப்பாற்றுங்கள்!” ஸ்டிக்கு கத்தினான்.'),
      B('Dog, monkey, cat, stickman — all together!', 'కుక్క, కోతి, పిల్లి, స్టిక్మాన్ — అందరూ కలిసి!', 'कुत्ता, बंदर, बिल्ली, स्टिकमैन — सब साथ!', 'நாய், குரங்கு, பூனை, ஸ்டிக்மேன் — எல்லோரும் சேர்ந்து!'),
      B('They held the roof. The baby stayed dry.', 'వాళ్లు పైకప్పు పట్టుకున్నారు. పిల్ల తడవలేదు.', 'उन्होंने छत पकड़ी। बच्चा सूखा रहा।', 'அவர்கள் கூரையைப் பிடித்தனர். குட்டி நனையவில்லை.'),
      B('From the clouds… a giant shadow fell!', 'మేఘాల నుంచి… పెద్ద నీడ పడింది!', 'बादलों से… एक विशाल परछाई गिरी!', 'மேகங்களிலிருந்து… பெரிய நிழல் விழுந்தது!')] },
  { n: 10, title: 'Mama of the Sky', guest: 'elephant', mood: 'dawn', sky: 0xffd9a0, ground: 0x63b04f, prop: 'door',
    cliff: 'Season 2: The Door in the Stone opens…',
    beats: [
      B('A giant sky-elephant landed, soft as a cloud.', 'పెద్ద ఆకాశ ఏనుగు మేఘంలా మెల్లగా దిగింది.', 'एक विशाल आकाश-हाथी बादल जैसी नरमी से उतरी।', 'பெரிய வான் யானை மேகம் போல மெதுவாக இறங்கியது.'),
      B('“You kept my baby safe,” she said. “Thank you.”', '“నా పిల్లను కాపాడారు. ధన్యవాదాలు,” అంది.', '“तुमने मेरे बच्चे को सुरक्षित रखा। धन्यवाद,” वह बोली।', '“என் குட்டியைக் காப்பாற்றினீர்கள். நன்றி,” என்றாள்.'),
      B('She touched the stone. It became a door of light.', 'ఆమె రాయిని తాకింది. అది వెలుగు తలుపు అయింది.', 'उसने पत्थर छुआ। वह रोशनी का दरवाज़ा बन गया।', 'அவள் கல்லைத் தொட்டாள். அது ஒளிக் கதவானது.'),
      B('“Brave hearts may enter,” said Mama.', '“ధైర్య హృదయాలు లోపలికి వెళ్లవచ్చు,” అంది అమ్మ.', '“बहादुर दिल अंदर जा सकते हैं,” माँ बोली।', '“துணிச்சலான இதயங்கள் நுழையலாம்,” என்றாள் அம்மா.'),
      B('Sticku and Milo held hands… and stepped in. Season 2 soon!', 'స్టిక్కు, మిలో చేతులు పట్టుకుని లోపలికి అడుగుపెట్టారు. సీజన్ 2 త్వరలో!', 'स्टिकू और मिलो हाथ पकड़कर अंदर गए। सीज़न 2 जल्द!', 'ஸ்டிக்குவும் மிலோவும் கைபிடித்து உள்ளே சென்றனர். சீசன் 2 விரைவில்!')] },
];
// Trend-matched genres (cat story + stickman + family moment + scary cliffhanger)
export const EP_GENRES = ['Cat story · mystery','Scary · cliffhanger','Comedy · monkey','Rescue · family','What-if · race','Scary · thieves','Mystery · crack','Family · baby','Emotional · together','Glow-up · finale'];
EPISODES.forEach((e,i)=>{ e.genre = EP_GENRES[i]; });
export const EP_SECONDS = 50;
export const beatAt = (t) => Math.min(4, Math.floor(t / (EP_SECONDS / 5)));
