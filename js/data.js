/**
 * lafzon — Static Data & Curated Showcases
 * Structured so curated shelves and full anthology posts can later be
 * hydrated directly from GET /api/posts without changing the UI layer.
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
      titlePlaceholder: 'Title or matla (optional)'
    },
    nazm: {
      label: 'Nazm',
      native: 'नज़्म',
      moodLabel: 'Lotus Moss Vellum',
      flowerName: 'Jasmine & Lotus Leaf',
      placeholder: 'Unfold your nazm around a single quiet memory or thought…',
      titlePlaceholder: 'Title of the nazm (optional)'
    },
    shayari: {
      label: 'Shayari',
      native: 'शायरी',
      moodLabel: 'Marigold Cream Paper',
      flowerName: 'Golden Marigold Sprig',
      placeholder: 'Let your shayari rest on the page — in Hindi, Urdu, or Roman…',
      titlePlaceholder: 'Title or unwaan (optional)'
    }
  };

  var OPENING_COUPLETS = [
    {
      text: 'कुछ बातें लफ़्ज़ों में नहीं समातीं,\nफिर भी लफ़्ज़ ही उन्हें घर देते हैं।',
      credit: '— Sher-e-Aghaaz · lafzon',
      script: 'hi'
    },
    {
      text: 'خاموشی جب قلم اٹھا لیتی ہے\nتو کاغذ پر بھی روشنی اتر آتی ہے',
      credit: '— Mehfil-e-lafzon · لفظوں',
      script: 'ur'
    },
    {
      text: 'Some silences ask for nothing more\nthan a quiet page and an unhurried pen.',
      credit: '— An Anthology for Independent Writers',
      script: 'ro'
    }
  ];

  var STORAGE_KEYS = {
    posts: 'lafzon:posts:v2',
    wah: 'lafzon:wah:v2',
    author: 'lafzon:author:v2',
    theme: 'lafzon:theme'
  };

  // Curated 5-slide Home Showcases (placeholder data until GET /api/posts)
  var SHOWCASES = [
    {
      id: 'most-liked-shayari',
      kicker: 'Readers’ Applause',
      title: 'Most Liked Shayari',
      subtitle: 'Five intimate couplets carried furthest by silent readers.',
      formFilter: 'shayari',
      slides: [
        {
          id: 'mls-1',
          form: 'shayari',
          title: '',
          body: 'कुछ बातें लफ़्ज़ों में नहीं समातीं,\nफिर भी लफ़्ज़ ही उन्हें घर देते हैं।',
          author: 'Aarav Mishra',
          wah: 184
        },
        {
          id: 'mls-2',
          form: 'shayari',
          title: '',
          body: 'اس نے بس اتنا کہا تھا، "پھر ملیں گے"\nاور ہم عمر بھر دروازہ کھولے بیٹھے ہیں',
          author: 'Zoya Farooqui',
          wah: 162
        },
        {
          id: 'mls-3',
          form: 'shayari',
          title: 'Dhoop aur Deewar',
          body: 'Shaam dhalte hi teri yaad ka rang gehra hota hai,\nJaise purani deewar par dhoop ka aakhiri pehra hota hai.',
          author: 'Kabir Sen',
          wah: 149
        },
        {
          id: 'mls-4',
          form: 'shayari',
          title: '',
          body: 'हमने ख़ामोशी को भी तहज़ीब से ओढ़ा है,\nहर किसी के सामने ज़ख़्म खोले नहीं जाते।',
          author: 'Meera Joshi',
          wah: 138
        },
        {
          id: 'mls-5',
          form: 'shayari',
          title: 'Khat ke Kinare',
          body: 'Jo khat kabhi bheje nahin gaye,\nUnhi mein sabse sacche pate likhe the.',
          author: 'Rehan Qureshi',
          wah: 127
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
          id: 'mlg-1',
          form: 'ghazal',
          title: 'हवाओं का पता',
          body: 'तेरा नाम हवाओं पर लिखा था मैंने,\nअब हर झोंका तेरा पता देता है।\n\nख़ामोशी भी एक ज़बान है इस शहर में,\nशोर हर बात को अधूरी बना देता है।',
          author: 'Raghavendra Tiwari',
          wah: 215
        },
        {
          id: 'mlg-2',
          form: 'ghazal',
          title: 'Shehar ki Khidkiyan',
          body: 'Shehar bahut bada hai, par koi apna nahin,\nHar khidki mein roshni hai, kisi mein sapna nahin.\n\nJo reh gaya tha hothon par, wohi sabse gehra tha,\nHar dard ko lafzon mein kehna bhi zaroori nahin.',
          author: 'Sana Rizvi',
          wah: 194
        },
        {
          id: 'mlg-3',
          form: 'ghazal',
          title: 'چراغ اور شام',
          body: 'شام کے سائے میں جب نام تمہارا آیا\nبجھتے ہوئے دیے میں بھی اک شعلہ سا جاگ آیا\n\nہم نے رکھا تھا چھپا کر جسے مدت سے کہیں\nآج وہ درد غزل بن کے لبوں تک آیا',
          author: 'Danish Alvi',
          wah: 176
        },
        {
          id: 'mlg-4',
          form: 'ghazal',
          title: 'बारिश के बाद',
          body: 'भीगी हुई मिट्टी में कोई ख़्वाब दबा है,\nहर बूँद किसी भूले हुए ख़त का पता है।\n\nहम ढूँढते फिरते हैं जिसे शोर की हद में,\nवो शख़्स तो अपने ही सुकूँ में छुपा है।',
          author: 'Nandini Verma',
          wah: 161
        },
        {
          id: 'mlg-5',
          form: 'ghazal',
          title: 'Purani Kitaab',
          body: 'Sukhe hue gulaab abhi tak mehekte hain,\nKuch log jaane ke baad bhi ghar mein rehte hain.\n\nAankhon ne seekh liya hai chup rehne ka hunar,\nAb saare gile sirf kaagaz se kehte hain.',
          author: 'Arjun Dev',
          wah: 153
        }
      ]
    },
    {
      id: 'lafzon-choice',
      kicker: 'Editors’ Anthology',
      title: 'Lafzon Choice',
      subtitle: 'Five handpicked works from independent voices across Ghazal, Nazm, and Shayari.',
      formFilter: 'all',
      slides: [
        {
          id: 'lc-1',
          form: 'nazm',
          title: 'चाय की भाप',
          body: 'कुछ यादें चाय की भाप जैसी होती हैं—\nउठती हैं,\nकमरे में चुपचाप महकती हैं,\nऔर देखते-देखते बिखर जाती हैं।\n\nपीछे रह जाती है बस एक गुनगुनी ख़ामोशी।',
          author: 'Kavya Nair',
          wah: 204
        },
        {
          id: 'lc-2',
          form: 'nazm',
          title: 'Ankahi Baatein',
          body: 'Sabse gehri baatein aksar bina bole kahi jaati hain—\nchupchaap paas aa baithna,\nek purane khat ka barson daraaz mein salamat rehna.\n\nShayad isi liye shayari apni lagti hai.',
          author: 'Devika Roy',
          wah: 188
        },
        {
          id: 'lc-3',
          form: 'ghazal',
          title: 'सफ़र की धूल',
          body: 'रास्तों ने कभी मंज़िल का गुमाँ न रखा,\nहमने भी पाँव में थकने का निशाँ न रखा।\n\nजिनसे मिलना था वो ख़्वाबों में उतर आए हैं,\nअब किसी मोड़ पर रुकने का बयाँ न रखा।',
          author: 'Imran Siddiqui',
          wah: 171
        },
        {
          id: 'lc-4',
          form: 'shayari',
          title: 'اکتوبر کی دھوپ',
          body: 'اکتوبر کی نرم دھوپ سی تھی وہ ملاقات\nنہ گرمی تھی، نہ سردی — بس ٹھہرا ہوا سکون تھا',
          author: 'Hina Kazmi',
          wah: 165
        },
        {
          id: 'lc-5',
          form: 'nazm',
          title: 'The Unsent Postcard',
          body: 'Between two monsoons I kept your name\npressed beneath a marigold petal—\nnot to hold you back,\nonly to remember how softly light once fell.',
          author: 'Pranav Kulkarni',
          wah: 158
        }
      ]
    }
  ];

  // Full Anthology Seed Works (for Page 2: diwan.html & local posting)
  var SEED_POSTS = [
    {
      id: 'seed-1',
      form: 'shayari',
      title: '',
      body: 'कुछ बातें लफ़्ज़ों में नहीं समातीं,\nफिर भी लफ़्ज़ ही उन्हें घर देते हैं।',
      author: 'Aarav Mishra',
      createdAt: Date.now() - 1000 * 60 * 45,
      wah: 184,
      owned: false
    },
    {
      id: 'seed-2',
      form: 'ghazal',
      title: 'हवाओं का पता',
      body: 'तेरा नाम हवाओं पर लिखा था मैंने,\nअब हर झोंका तेरा पता देता है।\n\nख़ामोशी भी एक ज़बान है इस शहर में,\nशोर हर बात को अधूरी बना देता है।\n\nगिरना बुरा नहीं, उठना सलीक़े से सीख,\nरास्ता चलने वालों को मंज़िल बता देता है।',
      author: 'Raghavendra Tiwari',
      createdAt: Date.now() - 1000 * 60 * 60 * 3,
      wah: 215,
      owned: false
    },
    {
      id: 'seed-3',
      form: 'nazm',
      title: 'चाय की भाप',
      body: 'कुछ यादें चाय की भाप जैसी होती हैं—\nउठती हैं,\nकमरे में चुपचाप महकती हैं,\nऔर देखते-देखते बिखर जाती हैं।\n\nपीछे रह जाती है बस एक गुनगुनी ख़ामोशी,\nऔर प्याली के किनारे ठहरा हुआ शाम का रंग।',
      author: 'Kavya Nair',
      createdAt: Date.now() - 1000 * 60 * 60 * 8,
      wah: 204,
      owned: false
    },
    {
      id: 'seed-4',
      form: 'shayari',
      title: '',
      body: 'اس نے بس اتنا کہا تھا، "پھر ملیں گے"\nاور ہم عمر بھر دروازہ کھولے بیٹھے ہیں',
      author: 'Zoya Farooqui',
      createdAt: Date.now() - 1000 * 60 * 60 * 16,
      wah: 162,
      owned: false
    },
    {
      id: 'seed-5',
      form: 'ghazal',
      title: 'Shehar ki Khidkiyan',
      body: 'Shehar bahut bada hai, par koi apna nahin,\nHar khidki mein roshni hai, kisi mein sapna nahin.\n\nJo reh gaya tha hothon par, wohi sabse gehra tha,\nHar dard ko lafzon mein kehna bhi zaroori nahin.',
      author: 'Sana Rizvi',
      createdAt: Date.now() - 1000 * 60 * 60 * 28,
      wah: 194,
      owned: false
    },
    {
      id: 'seed-6',
      form: 'nazm',
      title: 'Ankahi Baatein',
      body: 'Sabse gehri baatein aksar bina bole kahi jaati hain—\nchupchaap paas aa baithna,\nek purane khat ka barson daraaz mein salamat rehna.\n\nShayad isi liye shayari apni lagti hai;\nwoh ankahi baaton ko saans lene ki jagah deti hai.',
      author: 'Devika Roy',
      createdAt: Date.now() - 1000 * 60 * 60 * 40,
      wah: 188,
      owned: false
    }
  ];

  global.LAFZON_DATA = {
    ALLOWED_FORMS: ALLOWED_FORMS,
    FORM_META: FORM_META,
    OPENING_COUPLETS: OPENING_COUPLETS,
    SHOWCASES: SHOWCASES,
    STORAGE_KEYS: STORAGE_KEYS,
    SEED_POSTS: SEED_POSTS
  };
})(window);
