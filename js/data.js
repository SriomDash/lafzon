/**
 * lafzon — Static Data & Literary Configuration
 * Holds poetic form definitions, opening epigraph couplets,
 * storage keys, and featured works by independent writers.
 */
(function (global) {
  'use strict';

  var ALLOWED_FORMS = ['ghazal', 'shayari', 'nazm'];

  var FORM_META = {
    ghazal: {
      label: 'Ghazal',
      native: 'ग़ज़ल',
      placeholder: 'Compose your ghazal — couplets bound by qaafiya and radeef…',
      titlePlaceholder: 'Title or matla (optional)'
    },
    shayari: {
      label: 'Shayari',
      native: 'शायरी',
      placeholder: 'Let your shayari rest on the page — in Hindi, Urdu, or Roman…',
      titlePlaceholder: 'Title or unwaan (optional)'
    },
    nazm: {
      label: 'Nazm',
      native: 'नज़्म',
      placeholder: 'Unfold your nazm around a single quiet thought…',
      titlePlaceholder: 'Title of the nazm (optional)'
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

  var SEED_POSTS = [
    {
      id: 'seed-1',
      form: 'shayari',
      title: '',
      body: 'कुछ बातें लफ़्ज़ों में नहीं समातीं,\nफिर भी लफ़्ज़ ही उन्हें घर देते हैं।',
      author: 'lafzon',
      createdAt: Date.now() - 1000 * 60 * 45,
      wah: 12,
      owned: false
    },
    {
      id: 'seed-2',
      form: 'ghazal',
      title: 'हवाओं का पता',
      body: 'तेरा नाम हवाओं पर लिखा था मैंने,\nअब हर झोंका तेरा पता देता है।\n\nख़ामोशी भी एक ज़बान है इस शहर में,\nशोर हर बात को अधूरी बना देता है।\n\nगिरना बुरा नहीं, उठना सलीक़े से सीख,\nरास्ता चलने वालों को मंज़िल बता देता है।',
      author: 'lafzon',
      createdAt: Date.now() - 1000 * 60 * 60 * 3,
      wah: 19,
      owned: false
    },
    {
      id: 'seed-3',
      form: 'nazm',
      title: 'चाय की भाप',
      body: 'कुछ यादें चाय की भाप जैसी होती हैं—\nउठती हैं,\nकमरे में चुपचाप महकती हैं,\nऔर देखते-देखते बिखर जाती हैं।\n\nपीछे रह जाती है बस एक गुनगुनी ख़ामोशी,\nऔर प्याली के किनारे ठहरा हुआ शाम का रंग।',
      author: 'lafzon',
      createdAt: Date.now() - 1000 * 60 * 60 * 8,
      wah: 15,
      owned: false
    },
    {
      id: 'seed-4',
      form: 'shayari',
      title: '',
      body: 'اس نے بس اتنا کہا تھا، "پھر ملیں گے"\nاور ہم عمر بھر دروازہ کھولے بیٹھے ہیں',
      author: 'lafzon',
      createdAt: Date.now() - 1000 * 60 * 60 * 16,
      wah: 24,
      owned: false
    },
    {
      id: 'seed-5',
      form: 'ghazal',
      title: 'Shehar ki khidkiyan',
      body: 'Shehar bahut bada hai, par koi apna nahin,\nHar khidki mein roshni hai, kisi mein sapna nahin.\n\nJo reh gaya tha hothon par, wohi sabse gehra tha,\nHar dard ko lafzon mein kehna bhi zaroori nahin.',
      author: 'lafzon',
      createdAt: Date.now() - 1000 * 60 * 60 * 28,
      wah: 9,
      owned: false
    },
    {
      id: 'seed-6',
      form: 'nazm',
      title: 'Ankahi baatein',
      body: 'Sabse gehri baatein aksar bina bole kahi jaati hain—\nchupchaap paas aa baithna,\nek purane khat ka barson daraaz mein salamat rehna.\n\nShayad isi liye shayari apni lagti hai;\nwoh ankahi baaton ko saans lene ki jagah deti hai.',
      author: 'lafzon',
      createdAt: Date.now() - 1000 * 60 * 60 * 40,
      wah: 11,
      owned: false
    }
  ];

  global.LAFZON_DATA = {
    ALLOWED_FORMS: ALLOWED_FORMS,
    FORM_META: FORM_META,
    OPENING_COUPLETS: OPENING_COUPLETS,
    STORAGE_KEYS: STORAGE_KEYS,
    SEED_POSTS: SEED_POSTS
  };
})(window);
