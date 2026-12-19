/**
 * lafzon — Static Data & Curated Showcases
 * Populated with classic works by Mirza Ghalib, Faiz Ahmed Faiz, Jaun Elia,
 * Gulzar, Javed Akhtar, Rahat Indori, and Parveen Shakir.
 * Ready to hydrate dynamically from /api/showcases and /api/works.
 */
(function (global) {
  'use strict';

  var ALLOWED_FORMS = ['ghazal', 'nazm', 'shayari'];

  var FORM_META = {
    ghazal: {
      label: 'Ghazal',
      native: 'ग़ज़ल',
      moodLabel: 'Hibiscus Blush Parchment',
      flowerName: 'Pressed Hibiscus & Rose',
      placeholder: 'Compose your ghazal — couplets bound by qaafiya and radeef…',
      titlePlaceholder: 'Title or matla (required)',
      titleRequired: true,
      minTitleLen: 2,
      maxTitleLen: 120,
      minLines: 4,
      maxBodyLen: 2500,
      ruleHint: 'Title required · Min 4 lines (2 couplets) · Max 2,500 chars'
    },
    nazm: {
      label: 'Nazm',
      native: 'नज़्म',
      moodLabel: 'Lotus Moss Vellum',
      flowerName: 'Jasmine & Lotus Leaf',
      placeholder: 'Unfold your nazm around a single quiet memory or thought…',
      titlePlaceholder: 'Title of the nazm (required)',
      titleRequired: true,
      minTitleLen: 2,
      maxTitleLen: 120,
      minLines: 4,
      maxBodyLen: 4000,
      ruleHint: 'Title required · Min 4 lines · Max 4,000 chars'
    },
    shayari: {
      label: 'Shayari',
      native: 'शायरी',
      moodLabel: 'Marigold Cream Paper',
      flowerName: 'Golden Marigold Sprig',
      placeholder: 'Let your shayari rest on the page — in Hindi, Urdu, or Roman…',
      titlePlaceholder: 'Title or unwaan (optional)',
      titleRequired: false,
      minTitleLen: 0,
      maxTitleLen: 120,
      minLines: 1,
      maxBodyLen: 600,
      ruleHint: 'Title optional · Max 600 chars'
    }
  };

  var OPENING_COUPLETS = [
    {
      text: 'हज़ारों ख़्वाहिशें ऐसी कि हर ख़्वाहिश पे दम निकले,\nबहुत निकले मिरे अरमान लेकिन फिर भी कम निकले।',
      credit: '— Mirza Ghalib',
      script: 'hi'
    },
    {
      text: 'گلوں میں رنگ بھرے بادِ نوبہار چلے\nچلے بھی آؤ کہ گلشن کا کاروبار چلے',
      credit: '— Faiz Ahmed Faiz',
      script: 'ur'
    },
    {
      text: 'Bahut nazdeek aati ja rahi ho,\nBichhadne ka iraada kar liya kya?',
      credit: '— Jaun Elia',
      script: 'ro'
    }
  ];

  var STORAGE_KEYS = {
    posts: 'lafzon:posts:v3',
    wah: 'lafzon:wah:v3',
    author: 'lafzon:author:v2',
    theme: 'lafzon:theme'
  };

  // Curated 5-slide Home Showcases (mirrors GET /api/showcases)
  var SHOWCASES = [
    {
      id: 'most-liked-shayari',
      kicker: 'Readers’ Applause',
      title: 'Most Liked Shayari',
      subtitle: 'Five timeless shers carried across generations.',
      formFilter: 'shayari',
      slides: [
        {
          id: 'cls-s1',
          form: 'shayari',
          title: 'درد کا حد سے گزرنا',
          body: 'عشرتِ قطرہ ہے دریا میں فنا ہو جانا\nدرد کا حد سے گزرنا ہے دوا ہو جانا',
          author: 'Mirza Ghalib',
          wah: 342
        },
        {
          id: 'cls-s2',
          form: 'shayari',
          title: 'शाम से आँख में नमी',
          body: 'शाम से आँख में नमी सी है,\nआज फिर आपकी कमी सी है।',
          author: 'Gulzar',
          wah: 318
        },
        {
          id: 'cls-s3',
          form: 'shayari',
          title: 'Bichhadne Ka Iraada',
          body: 'Bahut nazdeek aati ja rahi ho,\nBichhadne ka iraada kar liya kya?',
          author: 'Jaun Elia',
          wah: 295
        },
        {
          id: 'cls-s4',
          form: 'shayari',
          title: 'तजुर्बा',
          body: 'क्यूँ डरें ज़िंदगी में क्या होगा,\nकुछ न होगा तो तजुर्बा होगा।',
          author: 'Javed Akhtar',
          wah: 274
        },
        {
          id: 'cls-s5',
          form: 'shayari',
          title: 'ये दुनिया है',
          body: 'बुलाती है मगर जाने का नहीं,\nये दुनिया है इधर जाने का नहीं।',
          author: 'Rahat Indori',
          wah: 261
        }
      ]
    },
    {
      id: 'most-liked-ghazal',
      kicker: 'In Traditional Cadence',
      title: 'Most Liked Ghazal',
      subtitle: 'Five treasured ghazals woven in qaafiya, radeef, and dusk light.',
      formFilter: 'ghazal',
      slides: [
        {
          id: 'cls-g1',
          form: 'ghazal',
          title: 'हज़ारों ख़्वाहिशें ऐसी',
          body: 'हज़ारों ख़्वाहिशें ऐसी कि हर ख़्वाहिश पे दम निकले,\nबहुत निकले मिरे अरमान लेकिन फिर भी कम निकले।\n\nनिकलना ख़ुल्द से आदम का सुनते आए हैं लेकिन,\nबहुत बे-आबरू हो कर तिरे कूचे से हम निकले।',
          author: 'Mirza Ghalib',
          wah: 412
        },
        {
          id: 'cls-g2',
          form: 'ghazal',
          title: 'گلوں میں رنگ بھرے',
          body: 'گلوں میں رنگ بھرے بادِ نوبہار چلے\nچلے بھی آؤ کہ گلشن کا کاروبار چلے\n\nقفس اداس ہے یارو صبا سے کچھ تو کہو\nکہیں تو بہرِ خدا آج ذکرِ یار چلے',
          author: 'Faiz Ahmed Faiz',
          wah: 389
        },
        {
          id: 'cls-g3',
          form: 'ghazal',
          title: 'कितनी दिलकश हो तुम',
          body: 'कितनी दिलकश हो तुम कितना दिल-जू हूँ मैं,\nक्या सितम है कि हम लोग मर जाएँगे।\n\nअब मिरी कोई ज़िंदगी ही नहीं,\nअब भी तुम मेरी ज़िंदगी हो क्या।',
          author: 'Jaun Elia',
          wah: 356
        },
        {
          id: 'cls-g4',
          form: 'ghazal',
          title: 'خوشبو',
          body: 'وہ تو خوشبو ہے ہواؤں میں بکھر جائے گا\nمسئلہ پھول کا ہے پھول کدھر جائے گا\n\nہم تو سمجھے تھے کہ اک زخم ہے بھر جائے گا\nکیا خبر تھی کہ رگِ جاں میں اتر جائے گا',
          author: 'Parveen Shakir',
          wah: 331
        },
        {
          id: 'cls-g5',
          form: 'ghazal',
          title: 'Safar Jaari Rakho',
          body: 'Aankhon mein paani rakho, hothon pe chingari rakho,\nZinda rehna hai toh tarkeebein bahut saari rakho.\n\nRaah ke patthar se badh kar kuch nahin hain manzilein,\nRaaste aawaz dete hain, safar jaari rakho.',
          author: 'Rahat Indori',
          wah: 309
        }
      ]
    },
    {
      id: 'lafzon-choice',
      kicker: 'Editors’ Anthology',
      title: 'Lafzon Choice',
      subtitle: 'Five enduring pieces handpicked across Ghazal, Nazm, and Shayari.',
      formFilter: 'all',
      slides: [
        {
          id: 'cls-c1',
          form: 'ghazal',
          title: 'हज़ारों ख़्वाहिशें ऐसी',
          body: 'हज़ारों ख़्वाहिशें ऐसी कि हर ख़्वाहिश पे दम निकले,\nबहुत निकले मिरे अरमान लेकिन फिर भी कम निकले।\n\nनिकलना ख़ुल्द से आदम का सुनते आए हैं लेकिन,\nबहुत बे-आबरू हो कर तिरे कूचे से हम निकले।',
          author: 'Mirza Ghalib',
          wah: 412
        },
        {
          id: 'cls-c2',
          form: 'ghazal',
          title: 'گلوں میں رنگ بھرے',
          body: 'گلوں میں رنگ بھرے بادِ نوبہار چلے\nچلے بھی آؤ کہ گلشن کا کاروبار چلے\n\nقفس اداس ہے یارو صبا سے کچھ تو کہو\nکہیں تو بہرِ خدا آج ذکرِ یار چلے',
          author: 'Faiz Ahmed Faiz',
          wah: 389
        },
        {
          id: 'cls-c3',
          form: 'ghazal',
          title: 'कितनी दिलकश हो तुम',
          body: 'कितनी दिलकश हो तुम कितना दिल-जू हूँ मैं,\nक्या सितम है कि हम लोग मर जाएँगे।\n\nअब मिरी कोई ज़िंदगी ही नहीं,\nअब भी तुम मेरी ज़िंदगी हो क्या।',
          author: 'Jaun Elia',
          wah: 356
        },
        {
          id: 'cls-c4',
          form: 'nazm',
          title: 'किताबें झाँकती हैं',
          body: 'किताबें झाँकती हैं बंद अलमारी के शीशों से,\nबड़ी हसरत से तकती हैं।\n\nमहीनों अब मुलाक़ातें नहीं होतीं,\nजो शामें उनकी सोहबत में कटा करती थीं।',
          author: 'Gulzar',
          wah: 344
        },
        {
          id: 'cls-c5',
          form: 'ghazal',
          title: 'خوشبو',
          body: 'وہ تو خوشبو ہے ہواؤں میں بکھر جائے گا\nمسئلہ پھول کا ہے پھول کدھر جائے گا\n\nہم تو سمجھے تھے کہ اک زخم ہے بھر جائے گا\nکیا خبر تھی کہ رگِ جاں میں اتر جائے گا',
          author: 'Parveen Shakir',
          wah: 331
        }
      ]
    }
  ];

  // Full Anthology Dataset (16 classic works across 7 poets)
  var SEED_POSTS = [
    {
      id: 'w-ghalib-1',
      form: 'ghazal',
      title: 'हज़ारों ख़्वाहिशें ऐसी',
      body: 'हज़ारों ख़्वाहिशें ऐसी कि हर ख़्वाहिश पे दम निकले,\nबहुत निकले मिरे अरमान लेकिन फिर भी कम निकले।\n\nनिकलना ख़ुल्द से आदम का सुनते आए हैं लेकिन,\nबहुत बे-आबरू हो कर तिरे कूचे से हम निकले।',
      author: 'Mirza Ghalib',
      createdAt: Date.now() - 1000 * 60 * 60 * 4,
      wah: 412,
      owned: false
    },
    {
      id: 'w-faiz-1',
      form: 'ghazal',
      title: 'گلوں میں رنگ بھرے',
      body: 'گلوں میں رنگ بھرے بادِ نوبہار چلے\nچلے بھی آؤ کہ گلشن کا کاروبار چلے\n\nقفس اداس ہے یارو صبا سے کچھ تو کہو\nکہیں تو بہرِ خدا آج ذکرِ یار چلے',
      author: 'Faiz Ahmed Faiz',
      createdAt: Date.now() - 1000 * 60 * 60 * 9,
      wah: 389,
      owned: false
    },
    {
      id: 'w-jaun-1',
      form: 'ghazal',
      title: 'कितनी दिलकश हो तुम',
      body: 'कितनी दिलकश हो तुम कितना दिल-जू हूँ मैं,\nक्या सितम है कि हम लोग मर जाएँगे।\n\nअब मिरी कोई ज़िंदगी ही नहीं,\nअब भी तुम मेरी ज़िंदगी हो क्या।',
      author: 'Jaun Elia',
      createdAt: Date.now() - 1000 * 60 * 60 * 14,
      wah: 356,
      owned: false
    },
    {
      id: 'w-gulzar-1',
      form: 'nazm',
      title: 'किताबें झाँकती हैं',
      body: 'किताबें झाँकती हैं बंद अलमारी के शीशों से,\nबड़ी हसरत से तकती हैं।\n\nमहीनों अब मुलाक़ातें नहीं होतीं,\nजो शामें उनकी सोहबत में कटा करती थीं।',
      author: 'Gulzar',
      createdAt: Date.now() - 1000 * 60 * 60 * 19,
      wah: 344,
      owned: false
    },
    {
      id: 'w-ghalib-2',
      form: 'shayari',
      title: 'درد کا حد سے گزرنا',
      body: 'عشرتِ قطرہ ہے دریا میں فنا ہو جانا\nدرد کا حد سے گزرنا ہے دوا ہو جانا',
      author: 'Mirza Ghalib',
      createdAt: Date.now() - 1000 * 60 * 60 * 25,
      wah: 342,
      owned: false
    },
    {
      id: 'w-parveen-1',
      form: 'ghazal',
      title: 'خوشبو',
      body: 'وہ تو خوشبو ہے ہواؤں میں بکھر جائے گا\nمسئلہ پھول کا ہے پھول کدھر جائے گا\n\nہم تو سمجھے تھے کہ اک زخم ہے بھر جائے گا\nکیا خبر تھی کہ رگِ جاں میں اتر جائے گا',
      author: 'Parveen Shakir',
      createdAt: Date.now() - 1000 * 60 * 60 * 32,
      wah: 331,
      owned: false
    },
    {
      id: 'w-gulzar-2',
      form: 'shayari',
      title: 'शाम से आँख में नमी',
      body: 'शाम से आँख में नमी सी है,\nआज फिर आपकी कमी सी है।',
      author: 'Gulzar',
      createdAt: Date.now() - 1000 * 60 * 60 * 38,
      wah: 318,
      owned: false
    },
    {
      id: 'w-rahat-2',
      form: 'ghazal',
      title: 'Safar Jaari Rakho',
      body: 'Aankhon mein paani rakho, hothon pe chingari rakho,\nZinda rehna hai toh tarkeebein bahut saari rakho.\n\nRaah ke patthar se badh kar kuch nahin hain manzilein,\nRaaste aawaz dete hain, safar jaari rakho.',
      author: 'Rahat Indori',
      createdAt: Date.now() - 1000 * 60 * 60 * 44,
      wah: 309,
      owned: false
    },
    {
      id: 'w-jaun-3',
      form: 'shayari',
      title: 'Bichhadne Ka Iraada',
      body: 'Bahut nazdeek aati ja rahi ho,\nBichhadne ka iraada kar liya kya?',
      author: 'Jaun Elia',
      createdAt: Date.now() - 1000 * 60 * 60 * 52,
      wah: 295,
      owned: false
    },
    {
      id: 'w-faiz-2',
      form: 'nazm',
      title: 'मुझ से पहली सी मोहब्बत',
      body: 'मुझ से पहली सी मोहब्बत मिरे महबूब न माँग,\nमैंने समझा था कि तू है तो दरख़्शाँ है हयात।\n\nऔर भी दुख हैं ज़माने में मोहब्बत के सिवा,\nराहतें और भी हैं वस्ल की राहत के सिवा।',
      author: 'Faiz Ahmed Faiz',
      createdAt: Date.now() - 1000 * 60 * 60 * 60,
      wah: 288,
      owned: false
    },
    {
      id: 'w-javed-1',
      form: 'shayari',
      title: 'तजुर्बा',
      body: 'क्यूँ डरें ज़िंदगी में क्या होगा,\nकुछ न होगा तो तजुर्बा होगा।',
      author: 'Javed Akhtar',
      createdAt: Date.now() - 1000 * 60 * 60 * 68,
      wah: 274,
      owned: false
    },
    {
      id: 'w-rahat-1',
      form: 'shayari',
      title: 'ये दुनिया है',
      body: 'बुलाती है मगर जाने का नहीं,\nये दुनिया है इधर जाने का नहीं।',
      author: 'Rahat Indori',
      createdAt: Date.now() - 1000 * 60 * 60 * 75,
      wah: 261,
      owned: false
    },
    {
      id: 'w-ghalib-3',
      form: 'ghazal',
      title: 'Dil-e-Naadaan',
      body: 'Dil-e-naadaan tujhe hua kya hai,\nAakhir is dard ki dawa kya hai.\n\nHum ko un se wafa ki hai ummeed,\nJo nahin jaante wafa kya hai.',
      author: 'Mirza Ghalib',
      createdAt: Date.now() - 1000 * 60 * 60 * 84,
      wah: 249,
      owned: false
    },
    {
      id: 'w-javed-2',
      form: 'nazm',
      title: 'नए रास्तों की तलाश',
      body: 'हम को तो बस तलाश नए रास्तों की है,\nहम हैं मुसाफ़िर ऐसे जो मंज़िल से आए हैं।',
      author: 'Javed Akhtar',
      createdAt: Date.now() - 1000 * 60 * 60 * 92,
      wah: 236,
      owned: false
    },
    {
      id: 'w-faiz-3',
      form: 'nazm',
      title: 'बोल कि लब आज़ाद हैं तेरे',
      body: 'बोल कि लब आज़ाद हैं तेरे,\nबोल ज़बाँ अब तक तेरी है।\n\nतेरा सुतवाँ जिस्म है तेरा,\nबोल कि जाँ अब तक तेरी है।',
      author: 'Faiz Ahmed Faiz',
      createdAt: Date.now() - 1000 * 60 * 60 * 102,
      wah: 224,
      owned: false
    },
    {
      id: 'w-jaun-2',
      form: 'shayari',
      title: 'نیا ایک ربط',
      body: 'نیا اک ربط پیدا کیوں کریں ہم\nبچھڑنا ہے تو جھگڑا کیوں کریں ہم',
      author: 'Jaun Elia',
      createdAt: Date.now() - 1000 * 60 * 60 * 110,
      wah: 215,
      owned: false
    }
  ];

  // Poet Profiles (mirrors Supabase `profiles` table for offline/static fallback)
  var POET_PROFILES = [
    {
      username: 'mirza_ghalib',
      pen_name: 'Mirza Ghalib',
      avatar_url: null,
      bio: 'Preeminent Urdu and Persian poet of Delhi whose ghazals turned longing and philosophy into timeless verse.',
      is_verified: true
    },
    {
      username: 'faiz_ahmed_faiz',
      pen_name: 'Faiz Ahmed Faiz',
      avatar_url: null,
      bio: 'Revolutionary lyricist and progressive Urdu poet weaving tenderness with quiet defiance.',
      is_verified: true
    },
    {
      username: 'jaun_elia',
      pen_name: 'Jaun Elia',
      avatar_url: null,
      bio: 'Philosopher-poet of Amroha and Karachi celebrated for raw, razor-sharp intimacy and melancholic wit.',
      is_verified: true
    },
    {
      username: 'gulzar',
      pen_name: 'Gulzar',
      avatar_url: null,
      bio: 'Poet, lyricist, and storyteller whose trivenis and nazms hold everyday silences in warm light.',
      is_verified: true
    },
    {
      username: 'javed_akhtar',
      pen_name: 'Javed Akhtar',
      avatar_url: null,
      bio: 'Celebrated Urdu and Hindi poet-lyricist known for lucid craft, reflection, and modern classic couplets.',
      is_verified: true
    },
    {
      username: 'rahat_indori',
      pen_name: 'Rahat Indori',
      avatar_url: null,
      bio: 'Master of the mushaira stage whose couplets carry fire, courage, and unmistakable rhythm.',
      is_verified: true
    },
    {
      username: 'parveen_shakir',
      pen_name: 'Parveen Shakir',
      avatar_url: null,
      bio: 'Pioneering voice in modern Urdu poetry, remembered for Khushboo and lyrical emotional candor.',
      is_verified: true
    }
  ];

  global.LAFZON_DATA = {
    ALLOWED_FORMS: ALLOWED_FORMS,
    FORM_META: FORM_META,
    OPENING_COUPLETS: OPENING_COUPLETS,
    SHOWCASES: SHOWCASES,
    STORAGE_KEYS: STORAGE_KEYS,
    POET_PROFILES: POET_PROFILES,
    SEED_POSTS: SEED_POSTS
  };
})(window);
