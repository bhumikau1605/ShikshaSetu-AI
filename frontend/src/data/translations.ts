import type { LanguageCode } from '@/lib/languages';

/** Prepared translations of sentences in the sample documents. Technical terms stay in English. */
export const SAMPLE_TRANSLATIONS: ({ en: string } & Record<Exclude<LanguageCode, 'en'>, string>)[] = [
  {
    en: 'The Transmission Control Protocol establishes a reliable connection between two devices.',
    kn: 'ಟ್ರಾನ್ಸ್‌ಮಿಷನ್ ಕಂಟ್ರೋಲ್ ಪ್ರೋಟೋಕಾಲ್ (TCP) ಎರಡು ಸಾಧನಗಳ ನಡುವೆ ವಿಶ್ವಾಸಾರ್ಹ ಸಂಪರ್ಕವನ್ನು ಸ್ಥಾಪಿಸುತ್ತದೆ.',
    hi: 'ट्रांसमिशन कंट्रोल प्रोटोकॉल (TCP) दो उपकरणों के बीच एक विश्वसनीय कनेक्शन स्थापित करता है।',
    ta: 'டிரான்ஸ்மிஷன் கண்ட்ரோல் புரோட்டோகால் (TCP) இரண்டு சாதனங்களுக்கு இடையே நம்பகமான இணைப்பை ஏற்படுத்துகிறது.',
    te: 'ట్రాన్స్‌మిషన్ కంట్రోల్ ప్రోటోకాల్ (TCP) రెండు పరికరాల మధ్య నమ్మకమైన కనెక్షన్‌ను ఏర్పాటు చేస్తుంది.',
  },
  {
    en: 'Before any data is sent, both sides agree on starting sequence numbers.',
    kn: 'ಯಾವುದೇ ಡೇಟಾವನ್ನು ಕಳುಹಿಸುವ ಮೊದಲು, ಎರಡೂ ಬದಿಗಳು ಆರಂಭಿಕ sequence number ಗಳನ್ನು ಒಪ್ಪಿಕೊಳ್ಳುತ್ತವೆ.',
    hi: 'कोई भी डेटा भेजने से पहले, दोनों पक्ष आरंभिक sequence numbers पर सहमत होते हैं।',
    ta: 'எந்தத் தரவும் அனுப்பப்படுவதற்கு முன், இரு தரப்பும் தொடக்க sequence number-களை ஒப்புக்கொள்கின்றன.',
    te: 'ఏదైనా డేటా పంపే ముందు, రెండు వైపులా ప్రారంభ sequence number లను అంగీకరిస్తాయి.',
  },
  {
    en: 'This exchange is known as the three-way handshake.',
    kn: 'ಈ ವಿನಿಮಯವನ್ನು three-way handshake ಎಂದು ಕರೆಯಲಾಗುತ್ತದೆ.',
    hi: 'इस आदान-प्रदान को three-way handshake कहा जाता है।',
    ta: 'இந்தப் பரிமாற்றம் three-way handshake என்று அழைக்கப்படுகிறது.',
    te: 'ఈ మార్పిడిని three-way handshake అంటారు.',
  },
  {
    en: 'Sequence numbers let the receiver put segments back in order, notice when one is missing, and discard duplicates.',
    kn: 'Sequence number ಗಳು segment ಗಳನ್ನು ಮತ್ತೆ ಕ್ರಮವಾಗಿ ಜೋಡಿಸಲು, ಕಾಣೆಯಾದುದನ್ನು ಗುರುತಿಸಲು ಮತ್ತು ನಕಲುಗಳನ್ನು ತೆಗೆದುಹಾಕಲು ಸ್ವೀಕರಿಸುವವರಿಗೆ ಸಹಾಯ ಮಾಡುತ್ತವೆ.',
    hi: 'Sequence numbers की मदद से receiver segments को सही क्रम में लगाता है, छूटे हुए segment को पहचानता है और दोहराए गए segments को हटा देता है।',
    ta: 'Sequence number-கள் மூலம் பெறுநர் segment-களை சரியான வரிசையில் அடுக்கவும், விடுபட்டதைக் கண்டறியவும், நகல்களை நீக்கவும் முடியும்.',
    te: 'Sequence number ల సహాయంతో receiver segment లను సరైన క్రమంలో అమర్చగలదు, తప్పిపోయిన దానిని గుర్తించగలదు, నకిలీలను తొలగించగలదు.',
  },
  {
    en: 'A lost segment is sent again when no acknowledgement arrives in time.',
    kn: 'ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ acknowledgement ಬರದಿದ್ದರೆ, ಕಳೆದುಹೋದ segment ಅನ್ನು ಮತ್ತೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.',
    hi: 'समय पर acknowledgement न मिलने पर खोया हुआ segment दोबारा भेजा जाता है।',
    ta: 'குறித்த நேரத்தில் acknowledgement வராவிட்டால், தொலைந்த segment மீண்டும் அனுப்பப்படுகிறது.',
    te: 'సమయానికి acknowledgement రాకపోతే, కోల్పోయిన segment మళ్లీ పంపబడుతుంది.',
  },
  {
    en: 'UDP sends datagrams without setting up a connection.',
    kn: 'UDP ಸಂಪರ್ಕವನ್ನು ಸ್ಥಾಪಿಸದೆ datagram ಗಳನ್ನು ಕಳುಹಿಸುತ್ತದೆ.',
    hi: 'UDP बिना कनेक्शन स्थापित किए datagrams भेजता है।',
    ta: 'UDP இணைப்பை ஏற்படுத்தாமல் datagram-களை அனுப்புகிறது.',
    te: 'UDP కనెక్షన్‌ను ఏర్పాటు చేయకుండానే datagram లను పంపుతుంది.',
  },
  {
    en: 'It does not guarantee delivery or order.',
    kn: 'ಇದು ತಲುಪುವಿಕೆ ಅಥವಾ ಕ್ರಮವನ್ನು ಖಾತರಿಪಡಿಸುವುದಿಲ್ಲ.',
    hi: 'यह डिलीवरी या क्रम की गारंटी नहीं देता।',
    ta: 'இது விநியோகத்தையோ வரிசையையோ உறுதி செய்வதில்லை.',
    te: 'ఇది డెలివరీకి గానీ క్రమానికి గానీ హామీ ఇవ్వదు.',
  },
  {
    en: 'The cell membrane forms a boundary between the inside of a cell and its environment.',
    kn: 'ಜೀವಕೋಶದ ಪೊರೆಯು (cell membrane) ಜೀವಕೋಶದ ಒಳಭಾಗ ಮತ್ತು ಅದರ ಪರಿಸರದ ನಡುವೆ ಗಡಿಯನ್ನು ರೂಪಿಸುತ್ತದೆ.',
    hi: 'कोशिका झिल्ली (cell membrane) कोशिका के भीतरी भाग और उसके वातावरण के बीच एक सीमा बनाती है।',
    ta: 'செல் சவ்வு (cell membrane) செல்லின் உட்பகுதிக்கும் அதன் சூழலுக்கும் இடையே ஒரு எல்லையை உருவாக்குகிறது.',
    te: 'కణ త్వచం (cell membrane) కణం లోపలి భాగానికి, దాని పరిసరాలకు మధ్య సరిహద్దును ఏర్పరుస్తుంది.',
  },
  {
    en: 'Mitochondria release usable energy from nutrients.',
    kn: 'Mitochondria ಪೋಷಕಾಂಶಗಳಿಂದ ಬಳಸಬಹುದಾದ ಶಕ್ತಿಯನ್ನು ಬಿಡುಗಡೆ ಮಾಡುತ್ತವೆ.',
    hi: 'Mitochondria पोषक तत्वों से उपयोगी ऊर्जा मुक्त करते हैं।',
    ta: 'Mitochondria ஊட்டச்சத்துகளிலிருந்து பயன்படுத்தக்கூடிய ஆற்றலை வெளியிடுகின்றன.',
    te: 'Mitochondria పోషకాల నుండి ఉపయోగపడే శక్తిని విడుదల చేస్తాయి.',
  },
];
