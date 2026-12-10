import { RecognizedToken, SignDefinition, SpeechLanguage } from '../types/signspeak';

const PUNCTUATION_SET = new Set(['.', ',', '?', '!']);

/**
 * Phrase grammar refinements for common 3-sign and 2-sign combinations in English, Kannada, and Hindi.
 * Checked in order (3-sign patterns first, then 2-sign patterns) for full natural sentences.
 */
const PHRASE_REFINEMENTS: Array<{
  pattern: string[];
  en: string;
  kn: string;
  knRoman: string;
  hi: string;
  hiRoman: string;
}> = [
  // 3-sign natural sentence patterns
  {
    pattern: ['hello', 'point_me', 'good'],
    en: 'Hello, I am doing good',
    kn: 'ನಮಸ್ಕಾರ, ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ',
    knRoman: 'Namaskaara, naanu chennaagiddene',
    hi: 'नमस्ते, मैं ठीक हूँ',
    hiRoman: 'Namaste, main theek hoon',
  },
  {
    pattern: ['hello', 'point_me', 'bad'],
    en: 'Hello, I am not feeling well',
    kn: 'ನಮಸ್ಕಾರ, ನನಗೆ ಆರೋಗ್ಯ ಸರಿ ಇಲ್ಲ',
    knRoman: 'Namaskaara, nanage aarogya sari illa',
    hi: 'नमस्ते, मेरी तबीयत ठीक नहीं है',
    hiRoman: 'Namaste, meri tabiyat theek nahin hai',
  },
  {
    pattern: ['hello', 'point_me', 'help'],
    en: 'Hello, I need help',
    kn: 'ನಮಸ್ಕಾರ, ನನಗೆ ಸಹಾಯ ಬೇಕು',
    knRoman: 'Namaskaara, nanage sahaaya beku',
    hi: 'नमस्ते, मुझे मदद चाहिए',
    hiRoman: 'Namaste, mujhe madad chahiye',
  },
  {
    pattern: ['hello', 'point_me', 'water'],
    en: 'Hello, I need water',
    kn: 'ನಮಸ್ಕಾರ, ನನಗೆ ನೀರು ಬೇಕು',
    knRoman: 'Namaskaara, nanage neeru beku',
    hi: 'नमस्ते, मुझे पानी चाहिए',
    hiRoman: 'Namaste, mujhe paani chahiye',
  },
  {
    pattern: ['hello', 'please', 'help'],
    en: 'Hello, please help me',
    kn: 'ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ',
    knRoman: 'Namaskaara, dayavittu nanage sahaaya maadi',
    hi: 'नमस्ते, कृपया मेरी मदद करें',
    hiRoman: 'Namaste, kripaya meri madad karen',
  },
  {
    pattern: ['hello', 'please', 'water'],
    en: 'Hello, please give me water',
    kn: 'ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ನನಗೆ ನೀರು ಕೊಡಿ',
    knRoman: 'Namaskaara, dayavittu nanage neeru kodi',
    hi: 'नमस्ते, कृपया मुझे पानी दीजिए',
    hiRoman: 'Namaste, kripaya mujhe paani dijiye',
  },
  {
    pattern: ['please', 'point_me', 'help'],
    en: 'Please help me',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ',
    knRoman: 'Dayavittu nanage sahaaya maadi',
    hi: 'कृपया मेरी मदद करें',
    hiRoman: 'Kripaya meri madad karen',
  },
  {
    pattern: ['please', 'point_me', 'water'],
    en: 'Please give me water',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu nanage neeru kodi',
    hi: 'कृपया मुझे पानी दीजिए',
    hiRoman: 'Kripaya mujhe paani dijiye',
  },
  {
    pattern: ['please', 'call_me', 'thank_you'],
    en: 'Please call me, thank you',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ಕರೆ ಮಾಡಿ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Dayavittu nanage kare maadi, dhanyavaadagalu',
    hi: 'कृपया मुझे कॉल करें, धन्यवाद',
    hiRoman: 'Kripaya mujhe call karen, dhanyavaad',
  },
  {
    pattern: ['point_me', 'good', 'thank_you'],
    en: 'I am doing good, thank you',
    kn: 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Naanu chennaagiddene, dhanyavaadagalu',
    hi: 'मैं ठीक हूँ, धन्यवाद',
    hiRoman: 'Main theek hoon, dhanyavaad',
  },
  {
    pattern: ['yes', 'point_me', 'good'],
    en: 'Yes, I am doing good',
    kn: 'ಹೌದು, ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ',
    knRoman: 'Haudu, naanu chennaagiddene',
    hi: 'हाँ, मैं ठीक हूँ',
    hiRoman: 'Haan, main theek hoon',
  },
  {
    pattern: ['yes', 'point_me', 'water'],
    en: 'Yes, I need water',
    kn: 'ಹೌದು, ನನಗೆ ನೀರು ಬೇಕು',
    knRoman: 'Haudu, nanage neeru beku',
    hi: 'हाँ, मुझे पानी चाहिए',
    hiRoman: 'Haan, mujhe paani chahiye',
  },
  {
    pattern: ['yes', 'point_me', 'help'],
    en: 'Yes, I need help',
    kn: 'ಹೌದು, ನನಗೆ ಸಹಾಯ ಬೇಕು',
    knRoman: 'Haudu, nanage sahaaya beku',
    hi: 'हाँ, मुझे मदद चाहिए',
    hiRoman: 'Haan, mujhe madad chahiye',
  },
  {
    pattern: ['no', 'point_me', 'good'],
    en: 'No, I am not feeling well',
    kn: 'ಇಲ್ಲ, ನನಗೆ ಚೆನ್ನಾಗಿಲ್ಲ',
    knRoman: 'Illa, nanage chennaagilla',
    hi: 'नहीं, मेरी तबीयत ठीक नहीं है',
    hiRoman: 'Nahin, meri tabiyat theek nahin hai',
  },

  // 2-sign natural sentence patterns
  {
    pattern: ['hello', 'thank_you'],
    en: 'Hello, how are you? Thank you',
    kn: 'ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಾ? ಧನ್ಯವಾದಗಳು',
    knRoman: 'Namaskaara, neevu hegiddeera? Dhanyavaadagalu',
    hi: 'नमस्ते, आप कैसे हैं? धन्यवाद',
    hiRoman: 'Namaste, aap kaise hain? Dhanyavaad',
  },
  {
    pattern: ['hello', 'good'],
    en: 'Hello, how are you? I am fine',
    kn: 'ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಾ? ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ',
    knRoman: 'Namaskaara, neevu hegiddeera? Naanu chennaagiddene',
    hi: 'नमस्ते, आप कैसे हैं? मैं ठीक हूँ',
    hiRoman: 'Namaste, aap kaise hain? Main theek hoon',
  },
  {
    pattern: ['hello', 'bad'],
    en: 'Hello, things are not good',
    kn: 'ನಮಸ್ಕಾರ, ಪರಿಸ್ಥಿತಿ ಚೆನ್ನಾಗಿಲ್ಲ',
    knRoman: 'Namaskaara, paristhiti chennaagilla',
    hi: 'नमस्ते, हालत ठीक नहीं है',
    hiRoman: 'Namaste, haalat theek nahin hai',
  },
  {
    pattern: ['hello', 'help'],
    en: 'Hello, please help me',
    kn: 'ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ಸಹಾಯ ಮಾಡಿ',
    knRoman: 'Namaskaara, dayavittu sahaaya maadi',
    hi: 'नमस्ते, कृपया मदद करें',
    hiRoman: 'Namaste, kripaya madad karen',
  },
  {
    pattern: ['hello', 'water'],
    en: 'Hello, please give me water',
    kn: 'ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ನೀರು ಕೊಡಿ',
    knRoman: 'Namaskaara, dayavittu neeru kodi',
    hi: 'नमस्ते, कृपया पानी दीजिए',
    hiRoman: 'Namaste, kripaya paani dijiye',
  },
  {
    pattern: ['hello', 'call_me'],
    en: 'Hello, please call me',
    kn: 'ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ನನಗೆ ಕರೆ ಮಾಡಿ',
    knRoman: 'Namaskaara, dayavittu nanage kare maadi',
    hi: 'नमस्ते, कृपया मुझे कॉल करें',
    hiRoman: 'Namaste, kripaya mujhe call karen',
  },
  {
    pattern: ['hello', 'sorry'],
    en: 'Hello, I am sorry',
    kn: 'ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ಕ್ಷಮಿಸಿ',
    knRoman: 'Namaskaara, dayavittu kshamisi',
    hi: 'नमस्ते, मुझे माफ़ कीजिए',
    hiRoman: 'Namaste, mujhe maaf kijiye',
  },
  {
    pattern: ['hello', 'i_love_you'],
    en: 'Hello, I love you',
    kn: 'ನಮಸ್ಕಾರ, ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ',
    knRoman: 'Namaskaara, naanu ninnannu preetisuttene',
    hi: 'नमस्ते, मैं तुमसे प्यार करता हूँ',
    hiRoman: 'Namaste, main tumse pyaar karta hoon',
  },

  {
    pattern: ['please', 'help'],
    en: 'Please help me',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ',
    knRoman: 'Dayavittu nanage sahaaya maadi',
    hi: 'कृपया मेरी मदद करें',
    hiRoman: 'Kripaya meri madad karen',
  },
  {
    pattern: ['help', 'please'],
    en: 'Please help me',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ',
    knRoman: 'Dayavittu nanage sahaaya maadi',
    hi: 'कृपया मेरी मदद कीजिए',
    hiRoman: 'Kripaya meri madad kijiye',
  },
  {
    pattern: ['water', 'please'],
    en: 'Please give me water',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu nanage neeru kodi',
    hi: 'कृपया मुझे पानी दीजिए',
    hiRoman: 'Kripaya mujhe paani dijiye',
  },
  {
    pattern: ['please', 'water'],
    en: 'Please give me water',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu nanage neeru kodi',
    hi: 'कृपया मुझे पानी दीजिए',
    hiRoman: 'Kripaya mujhe paani dijiye',
  },
  {
    pattern: ['please', 'stop'],
    en: 'Please stop',
    kn: 'ದಯವಿಟ್ಟು ನಿಲ್ಲಿಸಿ',
    knRoman: 'Dayavittu nillisi',
    hi: 'कृपया रुकिए',
    hiRoman: 'Kripaya rukiye',
  },
  {
    pattern: ['stop', 'please'],
    en: 'Please stop',
    kn: 'ದಯವಿಟ್ಟು ನಿಲ್ಲಿಸಿ',
    knRoman: 'Dayavittu nillisi',
    hi: 'कृपया रुकिए',
    hiRoman: 'Kripaya rukiye',
  },
  {
    pattern: ['please', 'call_me'],
    en: 'Please call me',
    kn: 'ದಯವಿಟ್ಟು ನನಗೆ ಕರೆ ಮಾಡಿ',
    knRoman: 'Dayavittu nanage kare maadi',
    hi: 'कृपया मुझे कॉल करें',
    hiRoman: 'Kripaya mujhe call karen',
  },
  {
    pattern: ['please', 'sorry'],
    en: 'Please forgive me, I am sorry',
    kn: 'ದಯವಿಟ್ಟು ನನ್ನನ್ನು ಕ್ಷಮಿಸಿ',
    knRoman: 'Dayavittu nannannu kshamisi',
    hi: 'कृपया मुझे माफ़ कीजिए',
    hiRoman: 'Kripaya mujhe maaf kijiye',
  },
  {
    pattern: ['point_me', 'good'],
    en: 'I am doing good',
    kn: 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ',
    knRoman: 'Naanu chennaagiddene',
    hi: 'मैं ठीक हूँ',
    hiRoman: 'Main theek hoon',
  },
  {
    pattern: ['point_me', 'bad'],
    en: 'I am not feeling well',
    kn: 'ನನಗೆ ಚೆನ್ನಾಗಿಲ್ಲ',
    knRoman: 'Nanage chennaagilla',
    hi: 'मेरी तबीयत ठीक नहीं है',
    hiRoman: 'Meri tabiyat theek nahin hai',
  },
  {
    pattern: ['point_me', 'water'],
    en: 'I need water',
    kn: 'ನನಗೆ ನೀರು ಬೇಕು',
    knRoman: 'Nanage neeru beku',
    hi: 'मुझे पानी चाहिए',
    hiRoman: 'Mujhe paani chahiye',
  },
  {
    pattern: ['point_me', 'help'],
    en: 'I need help',
    kn: 'ನನಗೆ ಸಹಾಯ ಬೇಕು',
    knRoman: 'Nanage sahaaya beku',
    hi: 'मुझे मदद चाहिए',
    hiRoman: 'Mujhe madad chahiye',
  },
  {
    pattern: ['point_me', 'sorry'],
    en: 'I am sorry',
    kn: 'ದಯವಿಟ್ಟು ನನ್ನನ್ನು ಕ್ಷಮಿಸಿ',
    knRoman: 'Dayavittu nannannu kshamisi',
    hi: 'मुझे माफ़ कीजिए',
    hiRoman: 'Mujhe maaf kijiye',
  },
  {
    pattern: ['point_me', 'call_me'],
    en: 'I will call you',
    kn: 'ನಾನು ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತೇನೆ',
    knRoman: 'Naanu nimage kare maaduttene',
    hi: 'मैं आपको कॉल करूँगा',
    hiRoman: 'Main aapko call karoonga',
  },
  {
    pattern: ['point_me', 'thank_you'],
    en: 'Thank you very much',
    kn: 'ನನ್ನ ತುಂಬಾ ಧನ್ಯವಾದಗಳು',
    knRoman: 'Nanna tumba dhanyavaadagalu',
    hi: 'मेरी तरफ़ से बहुत धन्यवाद',
    hiRoman: 'Meri taraf se bahut dhanyavaad',
  },
  {
    pattern: ['point_me', 'yes'],
    en: 'Yes, I agree',
    kn: 'ಹೌದು, ನಾನು ಒಪ್ಪುತ್ತೇನೆ',
    knRoman: 'Haudu, naanu opputtene',
    hi: 'हाँ, मैं सहमत हूँ',
    hiRoman: 'Haan, main sehmat hoon',
  },
  {
    pattern: ['point_me', 'no'],
    en: 'No, I do not want it',
    kn: 'ಇಲ್ಲ, ನನಗೆ ಬೇಡ',
    knRoman: 'Illa, nanage beda',
    hi: 'नहीं, मुझे नहीं चाहिए',
    hiRoman: 'Nahin, mujhe nahin chahiye',
  },
  {
    pattern: ['point_me', 'ok'],
    en: 'Okay, I agree',
    kn: 'ಸರಿ, ನನಗೆ ಒಪ್ಪಿಗೆ ಇದೆ',
    knRoman: 'Sari, nanage oppige ide',
    hi: 'ठीक है, मुझे मंजूर है',
    hiRoman: 'Theek hai, mujhe manzoor hai',
  },
  {
    pattern: ['point_me', 'stop'],
    en: 'I am stopping now',
    kn: 'ನಾನು ಈಗ ನಿಲ್ಲಿಸುತ್ತಿದ್ದೇನೆ',
    knRoman: 'Naanu eega nillisuttiddene',
    hi: 'मैं अभी रुक रहा हूँ',
    hiRoman: 'Main abhi ruk raha hoon',
  },
  {
    pattern: ['yes', 'please'],
    en: 'Yes, please',
    kn: 'ಹೌದು, ದಯವಿಟ್ಟು',
    knRoman: 'Haudu, dayavittu',
    hi: 'हाँ, कृपया',
    hiRoman: 'Haan, kripaya',
  },
  {
    pattern: ['yes', 'thank_you'],
    en: 'Yes, thank you',
    kn: 'ಹೌದು, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Haudu, dhanyavaadagalu',
    hi: 'हाँ, धन्यवाद',
    hiRoman: 'Haan, dhanyavaad',
  },
  {
    pattern: ['yes', 'good'],
    en: 'Yes, I am fine',
    kn: 'ಹೌದು, ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ',
    knRoman: 'Haudu, naanu chennaagiddene',
    hi: 'हाँ, मैं ठीक हूँ',
    hiRoman: 'Haan, main theek hoon',
  },
  {
    pattern: ['yes', 'ok'],
    en: 'Yes, okay',
    kn: 'ಹೌದು, ಸರಿ',
    knRoman: 'Haudu, sari',
    hi: 'हाँ, ठीक है',
    hiRoman: 'Haan, theek hai',
  },
  {
    pattern: ['yes', 'water'],
    en: 'Yes, I need water',
    kn: 'ಹೌದು, ನನಗೆ ನೀರು ಬೇಕು',
    knRoman: 'Haudu, nanage neeru beku',
    hi: 'हाँ, मुझे पानी चाहिए',
    hiRoman: 'Haan, mujhe paani chahiye',
  },
  {
    pattern: ['yes', 'help'],
    en: 'Yes, I need help',
    kn: 'ಹೌದು, ನನಗೆ ಸಹಾಯ ಬೇಕು',
    knRoman: 'Haudu, nanage sahaaya beku',
    hi: 'हाँ, मुझे मदद चाहिए',
    hiRoman: 'Haan, mujhe madad chahiye',
  },
  {
    pattern: ['no', 'thank_you'],
    en: 'No, thank you',
    kn: 'ಇಲ್ಲ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Illa, dhanyavaadagalu',
    hi: 'नहीं, धन्यवाद',
    hiRoman: 'Nahin, dhanyavaad',
  },
  {
    pattern: ['no', 'please'],
    en: 'No, please do not',
    kn: 'ಇಲ್ಲ, ದಯವಿಟ್ಟು ಬೇಡ',
    knRoman: 'Illa, dayavittu beda',
    hi: 'नहीं, कृपया ऐसा न करें',
    hiRoman: 'Nahin, kripaya aisa na karen',
  },
  {
    pattern: ['no', 'water'],
    en: 'No, I do not need water',
    kn: 'ಇಲ್ಲ, ನನಗೆ ನೀರು ಬೇಡ',
    knRoman: 'Illa, nanage neeru beda',
    hi: 'नहीं, मुझे पानी नहीं चाहिए',
    hiRoman: 'Nahin, mujhe paani nahin chahiye',
  },
  {
    pattern: ['no', 'help'],
    en: 'No, I do not need help',
    kn: 'ಇಲ್ಲ, ನನಗೆ ಸಹಾಯ ಬೇಡ',
    knRoman: 'Illa, nanage sahaaya beda',
    hi: 'नहीं, मुझे मदद नहीं चाहिए',
    hiRoman: 'Nahin, mujhe madad nahin chahiye',
  },
  {
    pattern: ['good', 'thank_you'],
    en: 'I am fine, thank you',
    kn: 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Naanu chennaagiddene, dhanyavaadagalu',
    hi: 'मैं ठीक हूँ, धन्यवाद',
    hiRoman: 'Main theek hoon, dhanyavaad',
  },
  {
    pattern: ['ok', 'thank_you'],
    en: 'Okay, thank you',
    kn: 'ಸರಿ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Sari, dhanyavaadagalu',
    hi: 'ठीक है, धन्यवाद',
    hiRoman: 'Theek hai, dhanyavaad',
  },
  {
    pattern: ['sorry', 'thank_you'],
    en: 'Sorry, and thank you',
    kn: 'ಕ್ಷಮಿಸಿ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Kshamisi, dhanyavaadagalu',
    hi: 'माफ़ कीजिए, धन्यवाद',
    hiRoman: 'Maaf kijiye, dhanyavaad',
  },
  {
    pattern: ['help', 'thank_you'],
    en: 'Please help, thank you',
    kn: 'ಸಹಾಯ ಮಾಡಿ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Sahaaya maadi, dhanyavaadagalu',
    hi: 'मदद करें, धन्यवाद',
    hiRoman: 'Madad karen, dhanyavaad',
  },
  {
    pattern: ['water', 'thank_you'],
    en: 'Water, thank you',
    kn: 'ನೀರು ಕೊಟ್ಟಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು',
    knRoman: 'Neeru kottiddakke dhanyavaadagalu',
    hi: 'पानी के लिए धन्यवाद',
    hiRoman: 'Paani ke liye dhanyavaad',
  },
  {
    pattern: ['num_1', 'water'],
    en: 'One glass of water, please',
    kn: 'ದಯವಿಟ್ಟು ಒಂದು ಲೋಟ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu ondu lota neeru kodi',
    hi: 'कृपया एक गिलास पानी दीजिए',
    hiRoman: 'Kripaya ek gilaas paani dijiye',
  },
  {
    pattern: ['num_2', 'water'],
    en: 'Two glasses of water, please',
    kn: 'ದಯವಿಟ್ಟು ಎರಡು ಲೋಟ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu eradu lota neeru kodi',
    hi: 'कृपया दो गिलास पानी दीजिए',
    hiRoman: 'Kripaya do gilaas paani dijiye',
  },
  {
    pattern: ['num_3', 'water'],
    en: 'Three glasses of water, please',
    kn: 'ದಯವಿಟ್ಟು ಮೂರು ಲೋಟ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu mooru lota neeru kodi',
    hi: 'कृपया तीन गिलास पानी दीजिए',
    hiRoman: 'Kripaya teen gilaas paani dijiye',
  },
  {
    pattern: ['num_4', 'water'],
    en: 'Four glasses of water, please',
    kn: 'ದಯವಿಟ್ಟು ನಾಲ್ಕು ಲೋಟ ನೀರು ಕೊಡಿ',
    knRoman: 'Dayavittu naalku lota neeru kodi',
    hi: 'कृपया चार गिलास पानी दीजिए',
    hiRoman: 'Kripaya chaar gilaas paani dijiye',
  },
];

/**
 * Additional everyday conversational phrases for English <-> Kannada <-> Hindi speech translation
 * in the Speech-to-Text module.
 */
export const CONVERSATIONAL_PHRASES: Array<{
  en: string;
  kn: string;
  knRoman: string;
  hi: string;
  hiRoman: string;
  aliases: string[];
}> = [
  {
    en: 'Good morning',
    kn: 'ಶುಭೋದಯ, ಶುಭ ಮುಂಜಾನೆ',
    knRoman: 'Shubhodaya, shubha munjaane',
    hi: 'सुप्रभात',
    hiRoman: 'Suprabhat',
    aliases: ['good morning', 'ಶುಭೋದಯ', 'सुप्रभात', 'शुभ प्रभात'],
  },
  {
    en: 'Good afternoon',
    kn: 'ಶುಭ ಮಧ್ಯಾಹ್ನ',
    knRoman: 'Shubha madhyaahna',
    hi: 'शुभ दोपहर',
    hiRoman: 'Shubh dopahar',
    aliases: ['good afternoon', 'ಶುಭ ಮಧ್ಯಾಹ್ನ', 'शुभ दोपहर'],
  },
  {
    en: 'Good evening',
    kn: 'ಶುಭ ಸಂಜೆ',
    knRoman: 'Shubha sanje',
    hi: 'शुभ संध्या',
    hiRoman: 'Shubh sandhya',
    aliases: ['good evening', 'ಶುಭ ಸಂಜೆ', 'शुभ संध्या'],
  },
  {
    en: 'Good night',
    kn: 'ಶುಭ ರಾತ್ರಿ',
    knRoman: 'Shubha raatri',
    hi: 'शुभ रात्रि',
    hiRoman: 'Shubh raatri',
    aliases: ['good night', 'ಶುಭ ರಾತ್ರಿ', 'शुभ रात्रि'],
  },
  {
    en: 'How are you?',
    kn: 'ನೀವು ಹೇಗಿದ್ದೀರಾ?',
    knRoman: 'Neevu hegiddheera?',
    hi: 'आप कैसे हैं?',
    hiRoman: 'Aap kaise hain?',
    aliases: ['how are you', 'ನೀವು ಹೇಗಿದ್ದೀರಿ', 'ನೀವು ಹೇಗಿದ್ದೀರಾ', 'ಹೇಗಿದ್ದೀರಾ', 'आप कैसे हैं', 'कैसे हो'],
  },
  {
    en: 'I am fine, thank you',
    kn: 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ, ಧನ್ಯವಾದಗಳು',
    knRoman: 'Naanu chennaagiddene, dhanyavaadagalu',
    hi: 'मैं ठीक हूँ, धन्यवाद',
    hiRoman: 'Main theek hoon, dhanyavaad',
    aliases: ['i am fine', 'im fine', 'i am good', 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ', 'मैं ठीक हूँ', 'मैं ठीक हूं'],
  },
  {
    en: 'What is your name?',
    kn: 'ನಿಮ್ಮ ಹೆಸರು ಏನು?',
    knRoman: 'Nimma hesaru enu?',
    hi: 'आपका नाम क्या है?',
    hiRoman: 'Aapka naam kya hai?',
    aliases: ['what is your name', 'ನಿಮ್ಮ ಹೆಸರು ಏನು', 'आपका नाम क्या है'],
  },
  {
    en: 'Nice to meet you',
    kn: 'ನಿಮ್ಮನ್ನು ಭೇಟಿಯಾಗಿ ತುಂಬಾ ಸಂತೋಷವಾಯಿತು',
    knRoman: 'Nimmannu bhetiyaagi tumba santoshavaayitu',
    hi: 'आपसे मिलकर खुशी हुई',
    hiRoman: 'Aapse milkar khushi hui',
    aliases: ['nice to meet you', 'ನಿಮ್ಮನ್ನು ಭೇಟಿಯಾಗಿ ಸಂತೋಷ', 'आपसे मिलकर खुशी हुई'],
  },
  {
    en: 'Please speak slowly',
    kn: 'ದಯವಿಟ್ಟು ನಿಧಾನವಾಗಿ ಮಾತನಾಡಿ',
    knRoman: 'Dayavittu nidhaanavaagi maatanaadi',
    hi: 'कृपया धीरे बोलिए',
    hiRoman: 'Kripaya dheere boliye',
    aliases: ['speak slowly', 'please speak slowly', 'ನಿಧಾನವಾಗಿ ಮಾತನಾಡಿ', 'धीरे बोलिए'],
  },
  {
    en: 'I did not understand',
    kn: 'ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ',
    knRoman: 'Nanage arthavaagalilla',
    hi: 'मुझे समझ नहीं आया',
    hiRoman: 'Mujhe samajh nahin aaya',
    aliases: ['i do not understand', "i don't understand", 'did not understand', 'ಅರ್ಥವಾಗಲಿಲ್ಲ', 'समझ नहीं आया'],
  },
  {
    en: 'Excuse me',
    kn: 'ಕ್ಷಮಿಸಿ, ದಯವಿಟ್ಟು ಕೇಳಿ',
    knRoman: 'Kshamisi, dayavittu keli',
    hi: 'माफ़ कीजिए',
    hiRoman: 'Maaf kijiye',
    aliases: ['excuse me', 'ಕ್ಷಮಿಸಿ', 'माफ कीजिए', 'माफ़ कीजिए'],
  },
  {
    en: 'Wait a minute',
    kn: 'ದಯವಿಟ್ಟು ಒಂದು ನಿಮಿಷ ಕಾಯಿರಿ',
    knRoman: 'Dayavittu ondu nimisha kaayiri',
    hi: 'एक मिनट रुकिए',
    hiRoman: 'Ek minute rukiye',
    aliases: ['wait a minute', 'one minute', 'ಒಂದು ನಿಮಿಷ', 'एक मिनट'],
  },
  {
    en: 'Where is the hospital?',
    kn: 'ಆಸ್ಪತ್ರೆ ಎಲ್ಲಿದೆ?',
    knRoman: 'Aaspatre ellide?',
    hi: 'अस्पताल कहाँ है?',
    hiRoman: 'Aspataal kahaan hai?',
    aliases: ['where is the hospital', 'hospital', 'ಆಸ್ಪತ್ರೆ', 'अस्पताल'],
  },
  {
    en: 'I need a doctor',
    kn: 'ನನಗೆ ವೈದ್ಯರ ಸಹಾಯ ಬೇಕು',
    knRoman: 'Nanage vaidyara sahaaya beku',
    hi: 'मुझे डॉक्टर की जरूरत है',
    hiRoman: 'Mujhe doctor ki zaroorat hai',
    aliases: ['need doctor', 'need a doctor', 'doctor', 'ವೈದ್ಯರು', 'डॉक्टर'],
  },
  {
    en: 'Thank you very much',
    kn: 'ನಿಮಗೆ ತುಂಬಾ ಧನ್ಯವಾದಗಳು',
    knRoman: 'Nimage tumba dhanyavaadagalu',
    hi: 'आपका बहुत-बहुत धन्यवाद',
    hiRoman: 'Aapka bahut bahut dhanyavaad',
    aliases: ['thank you very much', 'thank you so much', 'thanks a lot', 'ತುಂಬಾ ಧನ್ಯವಾದಗಳು', 'बहुत धन्यवाद'],
  },
  {
    en: 'Welcome',
    kn: 'ನಿಮಗೆ ಹೃತ್ಪೂರ್ವಕ ಸ್ವಾಗತ',
    knRoman: 'Nimage hrutpoorvaka swaagata',
    hi: 'आपका स्वागत है',
    hiRoman: 'Aapka swaagat hai',
    aliases: ['welcome', 'ಸ್ವಾಗತ', 'स्वागत'],
  },
  {
    en: 'Goodbye, take care',
    kn: 'ಹೋಗಿ ಬರುತ್ತೇನೆ, ಜಾಗರೂಕರಾಗಿರಿ',
    knRoman: 'Hogi baruttene, jaagarookaraagiri',
    hi: 'अलविदा, अपना ख्याल रखें',
    hiRoman: 'Alvida, apna khyaal rakhen',
    aliases: ['bye', 'goodbye', 'see you', 'take care', 'ಹೋಗಿ ಬರುತ್ತೇನೆ', 'अलविदा'],
  },
];

function endsWithTerminalPunctuation(text: string): boolean {
  return /[.,?!]$/.test(text.trim());
}

function joinTokens(words: string[], useClauseCommas = false): string {
  let result = '';
  for (const raw of words) {
    const w = raw.trim();
    if (!w) continue;
    if (PUNCTUATION_SET.has(w)) {
      result = result.trimEnd() + w;
    } else if (result.length === 0) {
      result = w;
    } else if (useClauseCommas && !endsWithTerminalPunctuation(result)) {
      result += `, ${w}`;
    } else {
      result += ` ${w}`;
    }
  }
  return result.trim();
}

export interface TrilingualSentenceOutput {
  en: string;
  kn: string;
  knRoman: string;
  hi: string;
  hiRoman: string;
}

export function composeTrilingualSentence(
  tokens: RecognizedToken[],
  allSigns: SignDefinition[]
): TrilingualSentenceOutput {
  if (tokens.length === 0) {
    return { en: '', kn: '', knRoman: '', hi: '', hiRoman: '' };
  }

  const signMap = new Map(allSigns.map((s) => [s.id, s]));

  const enWords: string[] = [];
  const knWords: string[] = [];
  const knRomanWords: string[] = [];
  const hiWords: string[] = [];
  const hiRomanWords: string[] = [];

  let i = 0;
  while (i < tokens.length) {
    const current = tokens[i];
    if (current.isPunctuation) {
      enWords.push(current.wordEn);
      knWords.push(current.wordKn);
      knRomanWords.push(current.wordEn);
      hiWords.push(current.wordHi);
      hiRomanWords.push(current.wordEn);
      i += 1;
      continue;
    }

    const next = i + 1 < tokens.length && !tokens[i + 1].isPunctuation ? tokens[i + 1] : null;
    const third =
      next && i + 2 < tokens.length && !tokens[i + 2].isPunctuation ? tokens[i + 2] : null;

    if (next && third) {
      const phrase3 = PHRASE_REFINEMENTS.find(
        (p) =>
          p.pattern.length === 3 &&
          p.pattern[0] === current.signId &&
          p.pattern[1] === next.signId &&
          p.pattern[2] === third.signId
      );
      if (phrase3) {
        enWords.push(phrase3.en);
        knWords.push(phrase3.kn);
        knRomanWords.push(phrase3.knRoman);
        hiWords.push(phrase3.hi);
        hiRomanWords.push(phrase3.hiRoman);
        i += 3;
        continue;
      }
    }

    if (next) {
      const phrase2 = PHRASE_REFINEMENTS.find(
        (p) =>
          p.pattern.length === 2 &&
          p.pattern[0] === current.signId &&
          p.pattern[1] === next.signId
      );
      if (phrase2) {
        enWords.push(phrase2.en);
        knWords.push(phrase2.kn);
        knRomanWords.push(phrase2.knRoman);
        hiWords.push(phrase2.hi);
        hiRomanWords.push(phrase2.hiRoman);
        i += 2;
        continue;
      }
    }

    const sign = signMap.get(current.signId);
    enWords.push(sign ? sign.translations.en : current.wordEn);
    knWords.push(sign ? sign.translations.kn : current.wordKn);
    knRomanWords.push(sign ? sign.translations.knRoman : current.wordKn);
    hiWords.push(sign ? sign.translations.hi : current.wordHi);
    hiRomanWords.push(sign ? sign.translations.hiRoman : current.wordHi);
    i += 1;
  }

  return {
    en: joinTokens(enWords, true),
    kn: joinTokens(knWords, true),
    knRoman: joinTokens(knRomanWords, true),
    hi: joinTokens(hiWords, true),
    hiRoman: joinTokens(hiRomanWords, true),
  };
}

export interface ReverseMatchResult {
  matchedTokens: Array<{
    spokenWord: string;
    sign: SignDefinition;
  }>;
  unmatchedWords: string[];
  translatedSummary: TrilingualSentenceOutput;
  conversationalMatch: {
    en: string;
    kn: string;
    knRoman: string;
    hi: string;
    hiRoman: string;
  } | null;
}

/**
 * Matches spoken/typed text in English, Kannada, or Hindi against our supported sign vocabulary
 * and conversational phrasebook. Explicitly separates matched signs from unsupported words.
 */
export function matchSpeechToSigns(
  inputText: string,
  vocabulary: SignDefinition[],
  _langHint?: SpeechLanguage
): ReverseMatchResult {
  const cleaned = inputText
    .replace(/[.,!?;:()"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return {
      matchedTokens: [],
      unmatchedWords: [],
      translatedSummary: { en: '', kn: '', knRoman: '', hi: '', hiRoman: '' },
      conversationalMatch: null,
    };
  }

  const lowerCleaned = cleaned.toLowerCase();
  const conversationalMatch =
    CONVERSATIONAL_PHRASES.find((p) =>
      p.aliases.some((alias) => lowerCleaned.includes(alias.toLowerCase()))
    ) ?? null;

  const words = cleaned.split(' ');
  const matchedTokens: ReverseMatchResult['matchedTokens'] = [];
  const unmatchedWords: string[] = [];

  let idx = 0;
  while (idx < words.length) {
    let matched = false;

    for (const span of [4, 3, 2, 1]) {
      if (idx + span > words.length) continue;
      const chunk = words
        .slice(idx, idx + span)
        .join(' ')
        .toLowerCase();

      const found = vocabulary.find((sign) => {
        const allKeys = [
          sign.name.toLowerCase(),
          sign.translations.en.toLowerCase(),
          sign.translations.kn.toLowerCase(),
          sign.translations.knRoman.toLowerCase(),
          sign.translations.hi.toLowerCase(),
          sign.translations.hiRoman.toLowerCase(),
          ...sign.keywords.en.map((k) => k.toLowerCase()),
          ...sign.keywords.kn.map((k) => k.toLowerCase()),
          ...sign.keywords.hi.map((k) => k.toLowerCase()),
        ];
        return allKeys.includes(chunk);
      });

      if (found) {
        matchedTokens.push({
          spokenWord: words.slice(idx, idx + span).join(' '),
          sign: found,
        });
        idx += span;
        matched = true;
        break;
      }
    }

    if (!matched) {
      unmatchedWords.push(words[idx]);
      idx += 1;
    }
  }

  const fakeTokens: RecognizedToken[] = matchedTokens.map((m, i) => ({
    uid: `rev-${i}`,
    signId: m.sign.id,
    wordEn: m.sign.translations.en,
    wordKn: m.sign.translations.kn,
    wordHi: m.sign.translations.hi,
    confidence: 1,
    timestamp: Date.now(),
  }));

  return {
    matchedTokens,
    unmatchedWords,
    translatedSummary: composeTrilingualSentence(fakeTokens, vocabulary),
    conversationalMatch,
  };
}

export const LANGUAGE_META: Record<
  SpeechLanguage,
  { label: string; nativeLabel: string; bcp47: string; recognitionBcp47: string }
> = {
  en: {
    label: 'English',
    nativeLabel: 'English',
    bcp47: 'en-IN',
    recognitionBcp47: 'en-IN',
  },
  kn: {
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    bcp47: 'kn-IN',
    recognitionBcp47: 'kn-IN',
  },
  hi: {
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    bcp47: 'hi-IN',
    recognitionBcp47: 'hi-IN',
  },
};
