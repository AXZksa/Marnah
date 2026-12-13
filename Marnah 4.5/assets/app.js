/* ============================================================
   MARNAH CINEMA — application
   Data: TMDB (server-proxied when available, direct fallback)
   Free library: window.MARNAH_OPEN_CINEMA (public-domain / CC)
   ============================================================ */
(() => {
  'use strict';

  const CFG = {
    API: 'https://api.themoviedb.org/3',
    IMG: 'https://image.tmdb.org/t/p/',
    KEY: '1f5c75ede29b58182d00c61da442c1a2',
  };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const icon = (n, c = '') => `<svg${c ? ` class="${c}"` : ''} aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#161a25"/><stop offset="1" stop-color="#090b11"/></linearGradient></defs><rect width="342" height="513" fill="url(#g)"/><text x="171" y="278" font-family="Arial" font-size="52" font-weight="bold" fill="#e9c184" opacity=".28" text-anchor="middle">M</text></svg>');
  const img = (p, size = 'w342') => (p ? CFG.IMG + size + p : PLACEHOLDER);
  const isHttp = /^https?:$/.test(location.protocol);

  /* ---------------- state ---------------- */
  const STORE = 'marnah:v2';
  const DEFAULT_STATE = {
    lang: 'ar',
    prefs: { preview: true, motion: false, consent: false },
    favorites: [],
    history: [],
    recent: [],
    positions: {},
    sources: [],
  };
  let state;
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    state = raw ? { ...DEFAULT_STATE, ...raw, prefs: { ...DEFAULT_STATE.prefs, ...(raw.prefs || {}) } } : structuredClone(DEFAULT_STATE);
  } catch { state = structuredClone(DEFAULT_STATE); }

  // migrate the old prototype data once
  if (!state.favorites.length) {
    try {
      const old = JSON.parse(localStorage.getItem('mashhad-favorites') || '[]');
      state.favorites = old.filter(Boolean).slice(0, 100);
    } catch {}
  }
  if (!state.history.length) {
    try {
      const old = JSON.parse(localStorage.getItem('mashhad-history') || '[]');
      state.history = old.filter(x => x && x.item).map(x => ({ key: x.key, item: x.item, progress: x.progress || 0, at: Date.now() }));
    } catch {}
  }

  const save = () => {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {}
    scheduleUserdataSync();
  };
  const saveSoon = (() => { let t; return () => { clearTimeout(t); t = setTimeout(save, 250); }; })();

  /* ---------------- tiny i18n ---------------- */
  const STR = {
    ar: {
      movie: 'فيلم', series: 'مسلسل', free: 'داخل المشغل', freeNow: 'شاهد الآن', watch: 'شاهد الآن', trailer: 'الإعلان',
      add: 'أضف لقائمتي', saved: 'في قائمتي', details: 'التفاصيل', empty: 'لا توجد عناصر لعرضها الآن',
      loading: 'جارٍ التحميل…', more: 'المزيد', overview: 'نظرة عامة', episodes: 'الحلقات', similar: 'مشابه',
      sources: 'المصادر', where: 'أين أشاهده؟', cast: 'طاقم العمل', facts: 'معلومات', season: 'الموسم',

      subtitles: 'الترجمة', quality: 'الجودة', off: 'إيقاف', results: 'نتيجة', searchHint: 'اكتب للبحث في أكثر من 900 ألف عنوان',
      notFound: 'لم نجد شيئاً', tryOther: 'جرّب كلمات أخرى أو أزل الفلاتر', loadMore: 'عرض المزيد', share: 'مشاركة',
      resume: 'استئناف من', login: 'تسجيل الدخول', logout: 'تسجيل الخروج', accounting: 'حسابك', freeTab: 'مكتبة مرناه',
      favTab: 'قائمتي', histTab: 'تابعت', ep: 'حلقة', eps: 'حلقات', min: 'د', hour: 'س', votes: 'تقييم', certification: 'التصنيف',
      language: 'اللغة', status: 'الحالة', network: 'الشبكة', seasons: 'مواسم', runtime: 'المدة', release: 'العرض',
      director: 'المخرج', creator: 'المبتكر', budget: 'الميزانية', revenue: 'الإيرادات', companies: 'الإنتاج',
      noSource: 'لا يوجد سيرفر متاح لهذا العمل', addSource: 'أضف مصدراً تملك حق بثّه', sourceNote: 'مرناه لا يستضيف ملفات فيديو. الأفلام والمسلسلات تعمل عبر سيرفرات مشاهدة مضمّنة من مشغّلات طرف ثالث، وعناوين المكتبة تُشغَّل مباشرة. أضف مصدرك المرخّص إن أردت بديلاً.',
    },
    en: {
      movie: 'Movie', series: 'Series', free: 'In player', freeNow: 'Watch now', watch: 'Watch now', trailer: 'Trailer',
      add: 'Add to my list', saved: 'In my list', details: 'Details', empty: 'Nothing to show right now',
      loading: 'Loading…', more: 'More', overview: 'Overview', episodes: 'Episodes', similar: 'Similar',
      sources: 'Sources', where: 'Where to watch', cast: 'Cast', facts: 'Facts', season: 'Season',

      subtitles: 'Subtitles', quality: 'Quality', off: 'Off', results: 'results', searchHint: 'Search over 900,000 titles',
      notFound: 'Nothing found', tryOther: 'Try other words or clear the filters', loadMore: 'Load more', share: 'Share',
      resume: 'Resume from', login: 'Sign in', logout: 'Sign out', accounting: 'Your account', freeTab: 'Marnah library',
      favTab: 'My list', histTab: 'Watched', ep: 'Episode', eps: 'Episodes', min: 'm', hour: 'h', votes: 'votes', certification: 'Rated',
      language: 'Language', status: 'Status', network: 'Network', seasons: 'Seasons', runtime: 'Runtime', release: 'Release',
      director: 'Director', creator: 'Creator', budget: 'Budget', revenue: 'Revenue', companies: 'Production',
      noSource: 'No server available for this title', addSource: 'Add a licensed source', sourceNote: 'Marnah hosts no video files. Movies and series play through embedded third-party streaming servers, while library titles play directly. Add your own licensed source if you want an alternative.',
    },
  };
  const t = k => (STR[state.lang] && STR[state.lang][k]) || k;
  const langParam = () => (state.lang === 'ar' ? 'ar-SA' : 'en-US');

  /* ============================================================
     Full interface translation (Arabic ⇄ English)
     A runtime dictionary lets us translate the whole document and
     every node injected later, without tagging each element.
     ============================================================ */
  const UI_EN = {
    /* brand / nav */
    'عالمك السينمائي': 'YOUR CINEMA WORLD',
    'الرئيسية': 'Home', 'أفلام': 'Movies', 'مسلسلات': 'Series', 'الأنمي': 'Anime',
    'استكشف': 'Explore', 'قائمتي': 'My list', 'فاجئني': 'Surprise me', 'رسائلي': 'My messages',
    'بحث': 'Search', 'حسابك': 'Your account', 'تغيير اللغة': 'Change language', 'إغلاق': 'Close',
    'العودة': 'Back', 'العودة إلى مرناه': 'Back to Marnah', 'غرفة العرض': 'Screening room',
    'عالم الأنمي': 'Anime world', 'مارناه': 'Marnah', 'مرناه': 'Marnah',

    /* hero */
    'اختيار مرناه لهذا اليوم': "Marnah's pick of the day",
    'ليلة تستحق الحكاية': 'A night worth the story',
    'اكتشف عوالم جديدة وحكايات تبقى معك. وجهتك لكل ما يستحق المشاهدة — بتريلرات فورية، مصادر مشاهدة متعددة، ومكتبة أفلام تعمل داخل المشغل.': 'Discover new worlds and stories that stay with you. Your destination for everything worth watching — instant trailers, multiple sources, and a library that plays in the player.',
    'شاهد الآن': 'Watch now', 'الإعلان': 'Trailer', 'استكشف الكل': 'Explore all',
    'أضف إلى قائمتي': 'Add to my list', 'مرّر للاكتشاف': 'Scroll to discover',
    'في قائمتي': 'In my list', 'أضف لقائمتي': 'Add to my list',

    /* sections */
    'أكمل من حيث وصلت': 'Continue where you left off',
    'تُحفظ متابعتك على هذا الجهاز': 'Your progress is saved on this device',
    'السجل الكامل': 'Full history',
    'الأكثر مشاهدة الآن': 'Most watched now',
    'أفلام يشاهدها العالم هذا الأسبوع': 'Movies the world is watching this week',
    'استكشف الأفلام': 'Explore movies',
    'مسلسلات تستحق السهرة': 'Series worth staying up for',
    'حلقات جديدة وحكايات لا تنتهي': 'New episodes and endless stories',
    'استكشف المسلسلات': 'Explore series',
    'حكايات من عالمنا العربي': 'Stories from the Arab world',
    'أفلام ومسلسلات عربية مختارة': 'Selected Arabic movies and series',
    'المزيد': 'More',
    'الأعلى تقييماً عبر الزمن': 'Top rated of all time',
    'كلاسيكيات لا تفقد بريقها': 'Classics that never lose their shine',
    'القائمة الكاملة': 'Full list',
    'قادم قريباً': 'Coming soon', 'احجز مكانك في الصف الأول': 'Save your front-row seat',
    'كل القادم': 'All upcoming',
    'مسلسلات كاملة': 'Complete series',
    'عوالم المسلسلات': 'Series worlds',
    'لآلئ مخفية': 'Hidden gems',
    'أفلام عالية التقييم لم تأخذ شهرتها الكاملة بعد': 'Highly rated films that never got their full spotlight',
    'اكتشف اللآلئ': 'Discover the gems',
    'سينما من كل العالم': 'Cinema from every corner of the world',
    'اليابان، فرنسا، كوريا، إسبانيا وأكثر — بلغاتها الأصلية': 'Japan, France, Korea, Spain and more — in their original languages',
    'سافر بالسينما': 'Travel through cinema',
    'حكاية في أقل من ساعة': 'A story in under an hour',
    'أفلام قصيرة مكثفة — للوقت الذي لا يكفي لفيلم طويل': 'Short, intense films for when there is no time for a feature',
    'كل الأفلام القصيرة': 'All short films',
    'كلاسيكيات تلفزيونية بمواسم وحلقات — اختر الحلقة والسيرفر داخل المشغل': 'TV classics with seasons and episodes — pick the episode and server in the player',
    'كل المسلسلات': 'All series',
    'عوالم الأنمي': 'Anime worlds',
    'أفلام ومسلسلات أنمي مختارة — عالم كامل في صفحة مستقلة': 'Selected anime films and series — a whole world on its own page',
    'افتح عالم الأنمي': 'Open the anime world',
    'عالم الأنمي بلا حدود.': 'An anime world without limits.',
    'بلا حدود.': 'No limits.',
    'أفلام ومسلسلات أنمي يابانية — أكشن، فانتازيا، شرائح من الحياة، وحكايات لا تُنسى. تصفح واستكشف بعمق داخل صفحة مستقلة.': 'Japanese anime films and series — action, fantasy, slice of life, and unforgettable stories. Browse and explore in depth on a dedicated page.',
    'ANIME UNIVERSE': 'ANIME UNIVERSE',
    'عنوان أنمي': 'Anime title', 'عناوين أنمي': 'Anime titles',
    'أكشن ومغامرة': 'Action & adventure', 'فانتازيا': 'Fantasy', 'خيال علمي': 'Sci-fi',
    'كوميديا': 'Comedy', 'دراما': 'Drama', 'رومانسي': 'Romance', 'رومانسية': 'Romance',
    'غموض': 'Mystery', 'أفلام أنمي': 'Anime films', 'رجوع': 'Back',
    'حلقات تعمل الآن': 'Episodes playing now',
    'الفائزون بالأوسكار': 'Oscar winners',
    'أفضل الأفلام التي حصدت الجوائز الكبرى': 'The greatest award-winning films',
    'أفضل أفلام التسعينيات': 'Best films of the nineties',
    'حكايات صنعت ذاكرة جيل كامل — 1990 إلى 1999': 'Stories that shaped a generation — 1990 to 1999',
    'كل التسعينيات': 'All the nineties',
    'أفضل أفلام الألفية': 'Best films of the 2000s',
    'السنوات التي أعادت تعريف السينما — 2000 إلى 2009': 'The years that redefined cinema — 2000 to 2009',
    'كل الألفية': 'All the 2000s',
    'أفضل أفلام 2010s': 'Best films of the 2010s',
    'عقد من الإبداع والتجريب — 2010 إلى 2019': 'A decade of creativity — 2010 to 2019',
    'كل العقد': 'The whole decade',
    'أفضل أفلام 2020s': 'Best films of the 2020s',
    'أحدث ما وصلت إليه السينما — 2020 حتى اليوم': 'The newest of cinema — 2020 to today',
    'كل الجديد': 'All the new',
    'مجموعات مرناه': 'Marnah collections',
    'اختر عالماً كاملاً بدل أن تتصفح بلا نهاية': 'Pick a whole world instead of endless scrolling',
    'على حسب مزاجك': 'By your mood',
    'اختر إحساس الليلة، ودعنا نختار الفيلم': 'Pick the feeling tonight, we will pick the film',

    /* footer */
    'محتوى عربي': 'Arabic content',
    'كل الأفلام والمسلسلات': 'All movies and series',
    'فاجئني بفيلم': 'Surprise me with a film',
    'سجل المشاهدة': 'Watch history',
    'الإعدادات': 'Settings',
    'اختصارات لوحة المفاتيح': 'Keyboard shortcuts',
    'تابعنا على إنستغرام': 'Follow us on Instagram',
    'مرناه وجهتك لاكتشاف الأفلام والمسلسلات: تصفح كل العوالم، شاهد عناوين المكتبة داخل المشغل، وأضف للأعمال الأخرى رابطاً مرخصاً تملك حق بثّه — مع سيرفرات متعددة وترجمة عربية.': 'Marnah is your destination for discovering movies and series: browse every world, play library titles in the player, and add a licensed link you own the rights to stream — with multiple servers and Arabic subtitles.',
    'مرناه صُنع بشغف للسينما': 'Marnah, made with a passion for cinema',
    'من أول مشهد إلى آخر credits: مرناه تفتح لك عالماً أوسع، وتحفظ لك ما يستحق العودة.': 'From the first scene to the final credits: Marnah opens a wider world and keeps everything worth returning to.',
    'صُنع بشغف للسينما العربية.': 'Made with passion for cinema.',
    'المحتوى الذي يعمل داخل مرناه هو ملكية عامة أو مصادر مرخّصة فقط. لا يستضيف مرناه أو يبث محتوى مقرصن.': 'Content playing on Marnah is public domain or licensed sources only. Marnah does not host or stream pirated content.',

    /* search overlay */
    'ابحث عن فيلم أو مسلسل…': 'Search movies and series…',
    'ابحث عن فيلم، مسلسل، أو ممثل…': 'Search movies, series, or people…',
    'ابحث بذكاء.': 'Search smart.', 'واختر بسرعة.': 'And choose fast.',
    'نتائج فورية ومنظمة عبر الأفلام والمسلسلات وعالم الأنمي. اكتب اسماً، نوعاً، أو مزاجاً — ودع مرناه تجد الباقي.': 'Instant, organized results across movies, series, and the anime universe. Type a name, a genre, or a mood — let Marnah find the rest.',
    'عنوان': 'title', 'عنوان للاكتشاف': 'titles to discover',
    'الكل': 'All', 'داخل المشغل': 'In player',
    'الأكثر صلة': 'Most relevant', 'الأعلى تقييماً': 'Top rated', 'الأحدث': 'Newest', 'الأكثر شعبية': 'Most popular',
    'كل السنوات': 'All years', 'قبل 1990': 'Before 1990',
    'بحثك الأخير': 'Your recent searches', 'مسح': 'Clear',
    'الأكثر رواجاً الآن': 'Trending now', 'جرّب البحث عن': 'Try searching for',
    'متاح للمشاهدة الآن': 'Available to watch now',
    'اضغط Enter لفتح أول نتيجة': 'Press Enter to open the first result',
    'عرض المزيد': 'Show more',

    /* watch */
    'المشاهدة': 'Screening', 'مشاركة': 'Share',
    'اختر سيرفراً للمشاهدة': 'Choose a server to watch',
    'قائمة السيرفرات أسفل المشغل مباشرة. يمكنك التبديل بين المصادر، اختيار اللغة والترجمة من شريط التحكم، أو إضافة رابط تملك حق بثّه.': 'The server list is right below the player. Switch sources, pick the audio and subtitles from the controls, or add a link you are licensed to stream.',
    'جارٍ التبديل…': 'Switching…', 'تشغيل': 'Play', 'رجوع 10 ثوان': 'Back 10 seconds',
    'تقديم 10 ثوان': 'Forward 10 seconds', 'كتم': 'Mute', 'مستوى الصوت': 'Volume',
    'اللغة والترجمة': 'Audio & subtitles', 'اللغة': 'Language', 'صورة داخل صورة': 'Picture in picture',
    'ملء الشاشة': 'Fullscreen', 'اللغة والصوت': 'Audio & language', 'الصوت': 'Audio',
    'الترجمة': 'Subtitles', 'تحميل ترجمة VTT من جهازي': 'Upload a VTT subtitle from my device',
    'سرعة التشغيل': 'Playback speed', 'السيرفرات': 'Servers', 'أضف مصدراً مرخصاً': 'Add a licensed source',
    'مصدر تملك حق بثّه': 'A source you are licensed to stream',
    'اسم المصدر / السيرفر': 'Source / server name',
    'https://… رابط MP4 أو HLS أو تضمين مرخّص': 'https://… an MP4, HLS, or licensed embed link',
    'نوع المصدر': 'Source type', 'ملف مباشر MP4': 'Direct MP4 file', 'بث HLS': 'HLS stream', 'تضمين خارجي': 'External embed',
    'الجودة': 'Quality', 'حفظ وتشغيل': 'Save and play', 'الحلقات': 'Episodes', 'الموسم': 'Season', 'التالية': 'Next',
    'أضف فقط روابط أو Embed APIs تملك ترخيص بثّها. لا يقبل مرناه مصادر قرصنة.': 'Add only links or embed APIs you are licensed to stream. Marnah does not accept pirated sources.',
    'السيرفر خارجي ومضمّن داخل المشغل. إذا ظهر فارغاً أو توقف، جرّب سيرفراً آخر من القائمة أو افتحه مباشرة.': 'This server is an external embed. If it stays blank or stops, try another server or open it directly.',
    'فتح مباشرة': 'Open directly', 'تشغيل الصوت': 'Unmute',
    'الإعلان يبدأ صامتاً — اضغط لتفعيل الصوت': 'The trailer starts muted — tap to unmute',
    'هذا السيرفر تضمين خارجي — استخدم أدوات المصدر للتحكم في الصوت والترجمة.': 'This is an external embed — use the source player for audio and subtitles.',
    'اختر مسار الترجمة أو ارفع ملف VTT عربي.': 'Pick a subtitle track or upload a VTT file.',
    'لا توجد ترجمة مدمجة لهذا السيرفر. يمكنك رفع ملف VTT عربي.': 'No embedded subtitles for this source. Upload a VTT file.',
    'مشاركة المشاهدة': 'Share', 'عادي': 'Normal', 'الأصلية': 'Original',

    /* login */
    'تسجيل الدخول': 'Sign in', 'تسجيل الخروج': 'Sign out', 'إنشاء حساب': 'Create account',
    'حساب مرناه': 'Marnah account', 'تيليجرام': 'Telegram', 'متابعة كزائر': 'Continue as guest',
    'ادخل إلى مرناه': 'Enter Marnah',
    'حساب مرناه في ثوانٍ. قائمتك وتقدمك محفوظان على كل الأجهزة — بلا تعقيد.': 'A Marnah account in seconds. Your list and progress synced across devices — without the hassle.',
    'تسجيل الدخول إلى مرناه': 'Sign in to Marnah',
    'مرحباً بعودتك — أدخل بياناتك للمتابعة.': 'Welcome back — enter your details to continue.',
    'إنشاء حساب جديد': 'Create a new account',
    'اسم مستخدم، كلمة مرور، وتبدأ المشاهدة.': 'Pick a username and password and start watching.',
    'لدي حساب': 'I have an account', 'إنشاء حساب': 'Create account', 'إنشاء الحساب': 'Create account',
    'الاسم المعروض': 'Display name', 'مثلاً: نورة': 'e.g. Noora',
    'اسم المستخدم أو البريد': 'Username or email', 'بريد الإشعارات': 'Notification email',
    'اختياري': 'optional', 'كلمة المرور': 'Password', 'إظهار': 'Show', 'إخفاء': 'Hide',
    '6 أحرف على الأقل': 'At least 6 characters',
    'كلمة المرور مشفّرة، والجلسة عبر كوكي آمن. أضف بريداً اختيارياً لاستلام رسائل الحساب، وستجد نسخة من كل رسالة داخل «رسائلي».': 'Your password is hashed and the session uses a secure cookie. Add an optional email to receive account messages; a copy of each message is kept in My messages.',
    'الدخول عبر تيليجرام': 'Sign in with Telegram', 'رمز لمرة واحدة — بلا كلمة مرور.': 'One-time code — no password.',
    'افتح البوت واحصل على ID': 'Open the bot and get your ID',
    'أو أدخل رقمك مباشرة': 'Or enter your ID directly',
    'كيف أجده؟': 'How do I find it?',
    'افتح البوت @MarnahBot في تيليجرام واضغط Start.': 'Open @MarnahBot in Telegram and press Start.',
    'سيرسل لك البوت رقم Telegram ID الخاص بك.': 'The bot will send you your Telegram ID.',
    'انسخ الأرقام فقط والصقها في الحقل أعلاه.': 'Copy just the numbers and paste them above.',
    'أرسل رمز التحقق': 'Send verification code',
    'دخول تيليجرام غير متاح الآن': 'Telegram sign-in is unavailable right now',
    'يمكنك استخدام حساب مرناه المحلي من التبويب الأول، أو المتابعة كزائر.': 'Use the Marnah account tab, or continue as a guest.',
    'أرسل لي في تيليجرام ما أفتحه وأتابعه (اختياري).': 'Send what I open and watch to Telegram (optional).',
    'لماذا تيليجرام؟': 'Why Telegram?',
    'تيليجرام خيار إضافي لمن يريد إشعارات النشاط. الحساب المحلي هو الافتراضي ويعمل دائماً. لا نرى رسائلك ولا جهات اتصالك.': 'Telegram is an optional add-on for activity notifications. The local account is the default and always works. We never see your messages or contacts.',
    'بالمتابعة أنت توافق على استخدام الموقع لأغراض الاكتشاف والمشاهدة القانونية فقط.': 'By continuing you agree to use the site for discovery and lawful viewing only.',
    'تحقق من الرمز': 'Verify the code',
    'أرسلنا رمزاً مكوّناً من 6 أرقام إلى محادثة البوت مع ': 'We sent a 6-digit code to the bot chat with ',
    'تأكيد وتسجيل الدخول': 'Confirm and sign in', 'تغيير الرقم': 'Change ID',
    'إعادة الإرسال خلال': 'Resend in', 'ث': 's', 'إرسال رمز جديد': 'Send a new code',
    'لم يصل الرمز؟': 'Did not get the code?',
    'افتح محادثة البوت وتأكد من عدم حظره، ثم اطلب رمزاً جديداً. الرمز صالح 5 دقائق فقط ولا يمكن استخدامه أكثر من 5 محاولات.': 'Open the bot chat and make sure it is not blocked, then request a new code. The code is valid for 5 minutes and 5 attempts.',
    'أهلاً بك في مرناه': 'Welcome to Marnah',
    'تم تسجيل الدخول بنجاح. قائمتك وتقدمك أصبحا جاهزين.': 'Signed in successfully. Your list and progress are ready.',
    'عضو مرناه': 'Marnah member', 'ابدأ الاستكشاف': 'Start exploring', 'حسابك': 'Your account',
    'كل شيء محفوظ وجاهز.': 'Everything is saved and ready.',
    'إشعارات النشاط': 'Activity notifications', 'أرسل ما أفتحه وأتابعه إلى تيليجرام': 'Send what I open and watch to Telegram',
    'قائمتي ومشاهداتي': 'My list and history', 'الإعدادات والمصادر': 'Settings and sources',
    'جلسة آمنة عبر كوكي HttpOnly — لا تُخزَّن أي كلمة مرور.': 'Secure HttpOnly cookie session — no password is stored.',

    /* profile / messages / library */
    'زائر مرناه': 'Marnah guest',
    'سجّل الدخول لحفظ قائمتك ومزامنة تقدمك': 'Sign in to save your list and sync your progress',
    'التفضيلات': 'Preferences',
    'بطاقة البوستر السريعة': 'Quick poster card',
    'عند المرور على بوستر، تظهر بطاقة أنيقة مع التفاصيل والإعلان الصامت': 'Hovering a poster reveals an elegant card with details and a silent trailer',
    'تقليل الحركة': 'Reduce motion', 'إيقاف الانتقالات والتأثيرات البصرية': 'Disable transitions and visual effects',
    'لغة الواجهة وبيانات الأفلام': 'Interface and title data language',
    'إشعارات النشاط في تيليجرام': 'Telegram activity notifications',
    'إرسال ما تفتحه وتتابعه إلى حسابك': 'Send what you open and watch to your account',
    'رسائل الحساب': 'Account messages', 'رسائل الإدارة والترحيب، محفوظة داخل حسابك': 'Admin and welcome messages, kept in your account',
    'مصادري المرخصة': 'My licensed sources', 'اسم المصدر': 'Source name',
    'رابط MP4 أو HLS تملك حق بثّه': 'MP4 or HLS link you are licensed to stream', 'إضافة': 'Add',
    'البيانات': 'Data', 'تصدير بياناتي': 'Export my data',
    'تنزيل نسخة JSON من قائمتك وسجلك': 'Download a JSON copy of your list and history',
    'تصدير': 'Export', 'مسح قائمتي وسجلي': 'Clear my list and history',
    'حذف كل المفضلة وسجل المشاهدة من هذا الجهاز': 'Delete all favorites and watch history from this device',
    'مسح': 'Clear',
    'وضع محلي: بياناتك محفوظة في هذا المتصفح فقط.': 'Local mode: your data is saved in this browser only.',
    'رسائل الترحيب وتحديثات الحساب. تبقى محفوظة هنا حتى لو لم يكن البريد أو تيليجرام مربوطاً.': 'Welcome messages and account updates. Kept here even if email or Telegram is not connected.',
    'تحديد الكل كمقروء': 'Mark all as read',
    'لا نشارك بريدك مع أي جهة. رسائل البريد اختيارية وتُرسل فقط بعد إعداد خدمة البريد على الخادم.': 'We never share your email. Emails are optional and only sent after the server mail service is configured.',
    'مكتبتي': 'My library', 'كل ما حفظته، وكل ما بدأته — في مكان واحد.': 'Everything you saved and started — in one place.',
    'قائمتي ومكتبتي': 'My list and library',
    'كل ما حفظته، وكل ما بدأته، وكل ما يستحق العودة إليه — بتجربة أوسع وأفخم.': 'Everything you saved, everything you started, and everything worth returning to — in a wider, richer experience.',
    'محفوظ': 'saved', 'في مكتبة مرناه': 'in the Marnah library',
    'ابحث وأضف المزيد': 'Search and add more', 'تابعت': 'Watched', 'مكتبة مرناه': 'Marnah library',

    /* explore */
    'استكشف': 'Explore', 'كل الأفلام والمسلسلات': 'All movies and series', 'في مكان واحد.': 'in one place.',
    'اكتشف الأكثر رواجاً، الأعلى تقييماً، الحكايات العربية، والكلاسيكيات الخالدة. شغّل عناوين المكتبة داخل المشغل، أو أضف رابطاً مرخصاً للأعمال الأخرى.': 'Discover the trending, the top rated, Arabic stories, and timeless classics. Play library titles in the player, or add a licensed link for other titles.',
    'فاجئني الآن': 'Surprise me now', 'كل الأفلام': 'All movies',
    'عربي': 'Arabic', 'كلاسيكيات': 'Classics', 'أنيميشن': 'Animation', 'عائلي': 'Family',
    'أفلام': 'Movies', 'مسلسلات': 'Series',
    'مجموعات مختارة': 'Featured collections', 'ابدأ من زاوية مختلفة': 'Start from a different angle',

    /* moods */
    'أكشن ونار': 'Action and fire', 'مطاردات وانفجارات': 'Chases and explosions',
    'ضحك بلا توقف': 'Nonstop laughs', 'كوميديا تخفف اليوم': 'Comedy to lighten the day',
    'دراما تلمس القلب': 'Drama that touches the heart', 'حكايات تبقى معك': 'Stories that stay with you',
    'رعب بعد منتصف الليل': 'Horror after midnight', 'لا تشاهدها وحدك': 'Do not watch alone',
    'حب وغرام': 'Love and romance', 'لليالي الهادئة': 'For quiet nights',
    'خيال علمي': 'Sci-fi', 'مستقبلات وعوالم أخرى': 'Futures and other worlds',
    'أنيميشن للعائلة': 'Animation for the family', 'لكل الأعمار': 'For all ages',
    'غموض وجريمة': 'Mystery and crime', 'حتى آخر دقيقة': 'Until the last minute',
    'وثائقيات': 'Documentaries', 'حقائق أغرب من الخيال': 'Stranger than fiction',

    /* collections */
    'اكتشف الآن': 'Discover now', 'كل الأفلام والمسلسلات': 'All movies and series',
    'كنوز كلاسيكية': 'Classic treasures', 'نوار ورعب من الزمن الجميل': 'Noir and horror from the golden age',
    'حكايات عربية': 'Arabic stories', 'أفلام ومسلسلات عربية': 'Arabic movies and series',
    'أفضل ما اختاره الجمهور': 'The best chosen by audiences',
    'ما سنشاهده لاحقاً': 'What we will watch next',

    /* misc */
    'جارٍ التحميل…': 'Loading…', 'جارٍ التشغيل…': 'Loading…', 'جارٍ فتح المصدر…': 'Opening source…',
    'جارٍ تشغيل الإعلان…': 'Loading trailer…', 'جارٍ تجهيز السيرفر العربي…': 'Preparing the Arabic server…',
    'لا توجد عناصر لعرضها الآن': 'Nothing to show right now', 'جارٍ تحميل الحلقات…': 'Loading episodes…',
    'نظرة عامة': 'Overview', 'مشابه': 'Similar', 'المصادر': 'Sources',
    'أين أشاهده؟': 'Where to watch', 'طاقم العمل': 'Cast', 'معلومات': 'Facts',
    'استئناف من': 'Resume from', 'حلقة': 'Episode', 'د': 'm', 'س': 'h',
    'التصنيف': 'Rated', 'الحالة': 'Status', 'الشبكة': 'Network', 'المواسم': 'Seasons',
    'المدة': 'Runtime', 'العرض': 'Release', 'المخرج': 'Director', 'المبتكر': 'Creator',
    'الميزانية': 'Budget', 'الإيرادات': 'Revenue', 'الإنتاج': 'Production',
    'لا يوجد سيرفر متاح لهذا العمل': 'No server available for this title',
    'أضف مصدراً تملك حق بثّه': 'Add a licensed source',
    'مرناه لا يستضيف ملفات فيديو. الأفلام والمسلسلات تعمل عبر سيرفرات مشاهدة مضمّنة من مشغّلات طرف ثالث، وعناوين المكتبة تُشغَّل مباشرة. أضف مصدرك المرخّص إن أردت بديلاً.': 'Marnah hosts no video files. Movies and series play through embedded third-party servers, while library titles play directly. Add your own licensed source if you want an alternative.',
    'لماذا مرناه؟': 'Why Marnah?', 'ملكية عامة': 'Public domain', 'مرخّص / ملكية عامة': 'Licensed / public domain',
    'ملف مباشر': 'Direct file', 'إعلان': 'Trailer', 'تضمين': 'Embed', 'سيرفر': 'server', 'سيرفرات': 'servers',
    'سيرفر عربي': 'Arabic server', 'سيرفر مشاهدة': 'Streaming server', 'مصدرك المرخص': 'Your licensed source',
    'سيرفر المكتبة': 'Library server', 'سيرفر مرناه': 'Marnah server', 'سيرفر احتياطي': 'Backup server',
    'مسلسل': 'Series', 'فيلم': 'Movie', 'الأصلية': 'Original', 'الصوت الأصلي': 'Original audio',
    'ممتاز': 'Great', 'جيد': 'Good', 'متوسط': 'Average',
    'لم نجد شيئاً': 'Nothing found', 'جرّب كلمات أخرى أو أزل الفلاتر': 'Try other words or clear the filters',
    'لا توجد عناوين في هذا التصنيف بعد': 'Nothing in this category yet',
    'جرّب تصنيفاً آخر أو تصفح المجموعات.': 'Try another category or browse collections.',
    'تعذر تحميل العناوين': 'Could not load titles', 'تحقق من الاتصال ثم أعد المحاولة.': 'Check your connection and try again.',
    'تعذر تحميل هذا القسم': 'Could not load this section', 'تحقق من الاتصال ثم أعد المحاولة': 'Check your connection and try again',
    'إعادة المحاولة': 'Retry', 'وضع محلي — بعض الميزات محدودة': 'Local mode — some features are limited',
    'لا توجد مصادر مضافة بعد. أضف رابط MP4/HLS تملك حق بثّه.': 'No custom sources yet. Add an MP4/HLS link you are licensed to stream.',
    'عام': 'Global', 'حذف': 'Delete', 'إزالة': 'Remove',
    'قائمتك فارغة': 'Your list is empty', 'اضغط على ♡ في أي فيلم أو مسلسل لتحفظه هنا.': 'Tap ♡ on any movie or series to save it here.',
    'لم تبدأ أي مشاهدة بعد': 'Nothing watched yet', 'ابدأ فيلماً من مكتبة مرناه وسنحفظ تقدمك تلقائياً.': 'Start a film and we will save your progress automatically.',
    'المكتبة فارغة': 'Library is empty', 'استكشف المكتبة': 'Explore library', 'ابحث عن عمل': 'Find something',
    'أعلاه': 'above', 'التالي': 'Next', 'السابق': 'Previous',

    /* anime page + late additions */
    '؟': '?', 'معاينة': 'Preview', 'التفاصيل': 'Details',
    'التنقل الرئيسي': 'Main navigation', 'اختيار مرناه': "Marnah's pick",
    'تنقل سريع': 'Quick navigation', 'البحث': 'Search', 'ترتيب النتائج': 'Sort results',
    'السنة': 'Year', 'تفاصيل العمل': 'Title details', 'الملف الشخصي': 'Profile',
    'معاينة الإعلانات': 'Trailer previews', 'اختصارات': 'Shortcuts',
    'الرقم 1': 'Digit 1', 'الرقم 2': 'Digit 2', 'الرقم 3': 'Digit 3',
    'الرقم 4': 'Digit 4', 'الرقم 5': 'Digit 5', 'الرقم 6': 'Digit 6',
    'noor أو you@mail.com': 'noor or you@mail.com',
    'عالمك السينمائي،': 'Your cinema world,',
    'أفلام ومسلسلات، سيرفرات متعددة، وترجمة عربية. احفظ قائمتك وتقدمك على كل الأجهزة بحساب مرناه.': 'Movies and series, multiple servers, and Arabic subtitles. Save your list and progress across devices with a Marnah account.',
    'عنوان للبحث والاكتشاف': 'A world to search and discover',
    'واجهة وترجمة عربية': 'Arabic interface and subtitles',
    'أفلام ومسلسلات': 'Movies and series',
    '«السينما هي الحياة، بحلقاتها المحذوفة.»': '“Cinema is life, with its deleted scenes.”',
    '— مارتن سكورسيزي': '— Martin Scorsese',
    'افتح البوت': 'Open the bot', 'في تيليجرام واضغط': 'in Telegram and press',
    'سيرسل لك البوت رقم': 'The bot will send you your', 'الخاص بك.': 'ID.',
    'أرسلنا رمزاً مكوّناً من 6 أرقام إلى محادثة البوت مع': 'We sent a 6-digit code to the bot chat with',
    'كل المسلسلات في مكان واحد': 'All series in one place',
    'عائلي وأنيميشن': 'Family & animation', 'مناسب لكل الأعمار': 'Suitable for all ages',
    'تنقّل أسرع، وكأنك في غرفة التحكم': 'Move faster, like you are in the control room',
    'فتح البحث': 'Open search', 'فتح البحث السريع': 'Open quick search',
    'إغلاق أي نافذة': 'Close any window', 'تشغيل / إيقاف الفيديو': 'Play / pause video',
    'تقديم / إرجاع 10 ثوان': 'Forward / rewind 10 seconds', 'كتم الصوت': 'Mute',
    'فيلم عشوائي': 'Random film',
    'مرناه. صُنع بشغف للسينما.': 'Marnah. Made with a passion for cinema.',
    'يوسف شاهين': 'Youssef Chahine', 'مسلسلات تركية': 'Turkish series',
  };
  const UI_AR = {};
  for (const ar in UI_EN) { const en = UI_EN[ar]; if (en && !(en in UI_AR)) UI_AR[en] = ar; }

  const textOriginals = new WeakMap();
  const attrOriginals = new WeakMap();
  const I18N_SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);
  let i18nSuppress = 0;

  function uiLookup(text, toEn) {
    const dict = toEn ? UI_EN : UI_AR;
    if (Object.prototype.hasOwnProperty.call(dict, text)) return dict[text];
    // dynamic patterns (season / episode / server numbers)
    if (toEn) {
      let m;
      if ((m = /^الموسم\s+([\d٠-٩]+)$/.exec(text))) return 'Season ' + m[1];
      if ((m = /^حلقة\s+([\d٠-٩]+)$/.exec(text))) return 'Episode ' + m[1];
      if ((m = /^سيرفر\s+([\d٠-٩]+)$/.exec(text))) return 'Server ' + m[1];
      if ((m = /^الرقم\s+([\d٠-٩]+)$/.exec(text))) return 'Digit ' + m[1];
      if ((m = /^(\d+)\s+سيرفر$/.exec(text))) return m[1] + ' servers';
      if ((m = /^(\d+)\s+حلقة$/.exec(text))) return m[1] + ' episodes';
    } else {
      let m;
      if ((m = /^Season\s+([\d]+)$/.exec(text))) return 'الموسم ' + m[1];
      if ((m = /^Episode\s+([\d]+)$/.exec(text))) return 'حلقة ' + m[1];
      if ((m = /^Server\s+([\d]+)$/.exec(text))) return 'سيرفر ' + m[1];
      if ((m = /^Digit\s+([\d]+)$/.exec(text))) return 'الرقم ' + m[1];
    }
    return undefined;
  }

  function translateTextNode(node, toEn) {
    const val = node.nodeValue;
    if (!val) return;
    const trimmed = val.trim();
    if (!trimmed) return;
    if (!toEn) {
      // Prefer a live reverse translation so freshly rendered English text
      // (not only the nodes we touched) turns back into Arabic correctly.
      const back = uiLookup(trimmed, false);
      if (back !== undefined) {
        const next = val.replace(trimmed, back);
        if (next !== val) { i18nSuppress++; node.nodeValue = next; i18nSuppress--; }
        return;
      }
      const orig = textOriginals.get(node);
      if (orig !== undefined && node.nodeValue !== orig) { i18nSuppress++; node.nodeValue = orig; i18nSuppress--; }
      return;
    }
    const mapped = uiLookup(trimmed, true);
    if (mapped === undefined) return;
    if (!textOriginals.has(node)) textOriginals.set(node, val);
    const next = val.replace(trimmed, mapped);
    if (next !== val) { i18nSuppress++; node.nodeValue = next; i18nSuppress--; }
  }

  const I18N_ATTRS = ['placeholder', 'title', 'aria-label', 'data-label'];
  function translateAttr(el, name, toEn) {
    if (!el.hasAttribute || !el.hasAttribute(name)) return;
    const val = el.getAttribute(name);
    if (!val) return;
    const trimmed = val.trim();
    if (!trimmed) return;
    let store = attrOriginals.get(el);
    if (!toEn && store && store[name] !== undefined) {
      if (el.getAttribute(name) !== store[name]) { i18nSuppress++; el.setAttribute(name, store[name]); i18nSuppress--; }
      return;
    }
    const mapped = uiLookup(trimmed, toEn);
    if (mapped === undefined) return;
    if (toEn) { if (!store) { store = {}; attrOriginals.set(el, store); } if (store[name] === undefined) store[name] = val; }
    const next = val.replace(trimmed, mapped);
    if (next !== val) { i18nSuppress++; el.setAttribute(name, next); i18nSuppress--; }
  }

  function walkI18n(node, toEn) {
    if (!node) return;
    if (node.nodeType === 3) { translateTextNode(node, toEn); return; }
    if (node.nodeType !== 1) return;
    const el = node;
    for (const a of I18N_ATTRS) translateAttr(el, a, toEn);
    if (I18N_SKIP.has(el.tagName)) return;
    for (const child of Array.from(el.childNodes)) walkI18n(child, toEn);
  }

  function translateDocument(toEn) {
    i18nSuppress++;
    try { walkI18n(document.body, toEn); } finally { i18nSuppress--; }
  }

  let i18nObserver = null;
  function startI18nObserver() {
    if (i18nObserver || !('MutationObserver' in window)) return;
    i18nObserver = new MutationObserver(muts => {
      if (i18nSuppress || state.lang !== 'en') return;
      for (const m of muts) {
        if (m.type === 'childList') { m.addedNodes.forEach(n => walkI18n(n, true)); }
        else if (m.type === 'characterData') { translateTextNode(m.target, true); }
        else if (m.type === 'attributes' && m.attributeName) { translateAttr(m.target, m.attributeName, true); }
      }
    });
    i18nObserver.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: I18N_ATTRS,
    });
  }

  /* ---------------- globals ---------------- */
  const cache = new Map();
  const catalog = new Map();
  const freeByTmdb = new Map();
  let freeItems = [];
  let trendingPromise = null;
  let heroItems = [];
  let heroIndex = 0;
  let heroRaf = null;
  let serverUp = isHttp;
  let botReady = false;
  let botUrl = '';
  let session = null;
  let inbox = [];
  let unread = 0;
  let inboxBusy = false;
  let detailData = null;
  let detailKey = '';
  let seasonCache = new Map();
  let lastActivity = '';
  let authTab = 'local', authMode = 'login';
  const pop = { el: null, timer: null, hideTimer: null, trailerTimer: null, token: 0, item: null };

  /* ---------------- server-side user data sync ---------------- */
  let syncTimer = null;
  let syncInFlight = false;
  let syncAgain = false;
  const canSync = () => Boolean(isHttp && serverUp && session && !session.local);

  function mergeById(listA, listB) {
    const map = new Map();
    for (const item of [...(listA || []), ...(listB || [])]) {
      if (!item || typeof item !== 'object') continue;
      const id = item.key || `${item.media_type || 'movie'}-${item.id ?? item.tmdbId}`;
      if (!id || id === 'movie-undefined' || id === 'tv-undefined') continue;
      const prev = map.get(id);
      if (!prev) { map.set(id, item); continue; }
      const atA = Number(prev.at || prev.addedAt || 0);
      const atB = Number(item.at || item.addedAt || 0);
      const keep = atB >= atA ? item : prev;
      map.set(id, { ...prev, ...keep });
    }
    return [...map.values()];
  }
  function mergeUserdata(remote) {
    if (!remote || typeof remote !== 'object') return;
    state.favorites = mergeById(remote.favorites, state.favorites);
    state.history = mergeById(remote.history, state.history).sort((a, b) => Number(b.at || 0) - Number(a.at || 0)).slice(0, 120);
    const pos = { ...(remote.positions || {}) };
    for (const [k, v] of Object.entries(state.positions || {})) {
      const a = pos[k], b = v;
      if (!a || Number(b?.at || 0) >= Number(a?.at || 0)) pos[k] = b;
    }
    state.positions = pos;
    state.sources = mergeById(remote.sources, state.sources);
    if (remote.prefs && typeof remote.prefs === 'object') {
      state.prefs = {
        ...state.prefs,
        preview: remote.prefs.preview ?? state.prefs.preview,
        motion: remote.prefs.motion ?? state.prefs.motion,
        consent: remote.prefs.consent ?? state.prefs.consent,
      };
    }
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {}
  }
  function snapshotUserdata() {
    return {
      favorites: state.favorites,
      history: state.history.filter(h => h && h.item).slice(0, 120),
      positions: state.positions,
      sources: state.sources,
      prefs: { ...state.prefs, lang: state.lang },
    };
  }
  async function pullUserdata() {
    if (!canSync()) return false;
    try {
      const r = await fetch('/api/userdata', { headers: { Accept: 'application/json' } });
      if (!r.ok) return false;
      const d = await r.json();
      mergeUserdata(d.data);
      return true;
    } catch { return false; }
  }
  function scheduleUserdataSync() {
    if (!canSync()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { pushUserdata(); }, 1400);
  }
  async function pushUserdata() {
    if (!canSync()) return;
    if (syncInFlight) { syncAgain = true; return; }
    syncInFlight = true;
    try {
      const r = await fetch('/api/userdata', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: snapshotUserdata() }),
      });
      if (r.status === 401) { /* session expired server-side; keep local data */ }
    } catch {}
    finally {
      syncInFlight = false;
      if (syncAgain) { syncAgain = false; scheduleUserdataSync(); }
    }
  }
  async function hydrateUserdata() {
    const ok = await pullUserdata();
    if (ok) {
      try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {}
      renderContinue();
      updateSaveButtons();
      populateAccount();
      scheduleUserdataSync();
    } else scheduleUserdataSync();
  }

  const typeOf = item => item.media_type || (item.first_air_date || item.name ? 'tv' : 'movie');
  const keyOf = item => `${typeOf(item)}-${item.id ?? item.tmdbId}`;
  const titleOf = item => {
    if (!item) return '';
    if (item.names) return item.names[state.lang] || item.names.ar || item.names.en || '';
    return state.lang === 'ar'
      ? (item.title || item.name || item.original_title || item.original_name || '')
      : (item.original_title || item.original_name || item.title || item.name || '');
  };
  const overviewOf = item => {
    if (!item) return '';
    if (item.overviewAr !== undefined && item.names) return state.lang === 'ar' ? (item.overviewAr || item.overviewEn || '') : (item.overviewEn || item.overviewAr || '');
    return item.overview || '';
  };
  const dateOf = item => (item.release_date || item.first_air_date || (item.year ? item.year + '-01-01' : '') || '').slice(0, 4);
  const typeLabel = item => (typeOf(item) === 'tv' ? t('series') : t('movie'));
  const isFree = item => Boolean(item && (item._free || (item._servers && item._servers.length)));
  const episodeCount = item => Number(item?._episodeCount || 0) || (item?._seasons || []).reduce((n, s) => n + (s.episodes || []).length, 0);
  const hasArabicSubs = subs => Array.isArray(subs) && subs.some(s => String(s.lang || '').toLowerCase().startsWith('ar') || /عرب/i.test(s.label || ''));
  const hasAnySubs = subs => Array.isArray(subs) && subs.length > 0;
  const langName = code => { try { return new Intl.DisplayNames([state.lang === 'ar' ? 'ar' : 'en'], { type: 'language' }).of(code) || code; } catch { return (code || '').toUpperCase(); } };
  const money = n => (Number(n) > 0 ? new Intl.NumberFormat(state.lang === 'ar' ? 'ar-EG' : 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : '—');
  const num = n => new Intl.NumberFormat(state.lang === 'ar' ? 'ar-EG' : 'en-US').format(Number(n) || 0);
  const runtimeText = n => {
    if (!n) return '—';
    const h = Math.floor(n / 60), m = n % 60;
    return h ? `${h}${t('hour')} ${m}${t('min')}` : `${m}${t('min')}`;
  };
  const seasonLabel = n => `${t('season')} ${num(n)}`;
  const epLabel = n => `${t('ep')} ${num(n)}`;
  const epTitle = e => (state.lang === 'ar' ? (e?.title || e?.name) : (e?.titleEn || e?.title || e?.name)) || epLabel(e?.number || 1);
  const countLabel = (n, one, many) => `${num(n)} ${t(Number(n) === 1 ? one : many)}`;
  const seasonTitleExtra = s => {
    const title = String(s?.title || s?.name || '').trim();
    if (!title) return '';
    if (/^(?:season|الموسم)\s*(?:\d+|[٠-٩]+|الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|الحادي عشر|الثاني عشر)$/i.test(title)) return '';
    if (/^(?:specials?|خاص)$/i.test(title)) return '';
    return ' · ' + esc(title);
  };
  const seasonsOf = item => (item && Array.isArray(item._seasons) ? item._seasons : []);
  const seasonByNumber = (item, n) => seasonsOf(item).find(s => Number(s.number) === Number(n)) || seasonsOf(item)[0] || null;
  const translationOf = (subs, lang) => (subs || []).find(s => String(s.lang || '').toLowerCase().startsWith(lang)) || null;
  const serverSlotLabel = i => `${state.lang === 'ar' ? 'سيرفر' : 'Server'} ${num(i + 1)}`;
  function serverLabelAr(label, i = 0) {
    const raw = String(label || '').trim() || `${state.lang === 'ar' ? 'سيرفر' : 'Server'} ${i + 1}`;
    if (/[\u0600-\u06FF]/.test(raw)) {
      return raw.replace(/ال?أرشيف|ال?ارشيف/g, state.lang === 'ar' ? 'المكتبة' : 'Library');
    }
    const mapped = raw
      .replace(/open\s*movie/ig, state.lang === 'ar' ? 'سيرفر مرناه' : 'Marnah server')
      .replace(/archive(?:\.org)?\s*(?:mirror|backup)?/ig, state.lang === 'ar' ? 'سيرفر المكتبة' : 'Library server')
      .replace(/mirror|backup/ig, state.lang === 'ar' ? 'سيرفر احتياطي' : 'Backup server')
      .replace(/\s*[-–—]\s*/g, ' · ')
      .replace(/\s*\u00b7\s*/g, ' \u00b7 ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return mapped || raw;
  }

  /* ---------------- data layer ---------------- */
  function cached(key) {
    const c = cache.get(key);
    if (c && Date.now() - c.t < 5 * 60_000) return c.data;
    return null;
  }
  async function tmdb(path, params = {}) {
    const { language, ...rest } = params;
    const p = new URLSearchParams();
    Object.entries(rest).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
    p.set('language', language || langParam());
    const key = path + '?' + p.toString();
    const hit = cached(key);
    if (hit) return hit;

    let data = null, error = null;
    if (serverUp) {
      try {
        const r = await fetch('/api/tmdb?path=' + encodeURIComponent(path) + '&' + p.toString(), { headers: { Accept: 'application/json' } });
        const j = await r.json().catch(() => null);
        if (r.ok && j && j.data) data = j.data;
        else error = new Error((j && j.error) || 'HTTP ' + r.status);
      } catch (e) { error = e; }
    }
    if (!data) {
      try {
        const q = new URLSearchParams(p);
        q.set('api_key', CFG.KEY);
        const r = await fetch(CFG.API + path + '?' + q);
        if (!r.ok) throw new Error('TMDB ' + r.status);
        data = await r.json();
      } catch (e) {
        if (error) throw error;
        throw e;
      }
    }
    cache.set(key, { t: Date.now(), data });
    return data;
  }
  const getTrending = () => (trendingPromise || (trendingPromise = tmdb('/trending/all/week')));

  async function sendActivity(action, title, progress) {
    if (!session || session.local || !state.prefs.consent) return;
    try {
      await fetch('/api/activity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, title, progress }),
      });
    } catch {}
  }

  /* ---------------- registration / persistence ---------------- */
  function register(item) {
    if (!item || item.id == null) return null;
    const key = keyOf(item);
    const prev = catalog.get(key) || {};
    const merged = { ...prev, ...item };
    if (freeByTmdb.has(String(item.id))) {
      const f = freeByTmdb.get(String(item.id));
      merged._free = true;
      merged._servers = merged._servers || f.servers;
      merged._subs = merged._subs || f.subtitles;
      merged.license = merged.license || f.license;
    }
    catalog.set(key, merged);
    return merged;
  }
  const getItem = key => catalog.get(key) || null;

  function seedFree() {
    const raw = Array.isArray(window.MARNAH_OPEN_CINEMA) ? window.MARNAH_OPEN_CINEMA : [];
    freeItems = raw.map(o => {
      const series = o.media_type === 'tv' && Array.isArray(o.seasons) && o.seasons.length;
      const firstEp = series ? (o.seasons[0].episodes || [])[0] : null;
      const item = {
        id: o.id || o.tmdbId, tmdbId: o.tmdbId || null, media_type: o.media_type || 'movie',
        title: o.titleAr, name: series ? o.titleAr : undefined,
        names: { ar: o.titleAr, en: o.titleEn },
        poster_path: o.poster, backdrop_path: o.backdrop,
        vote_average: o.rating, vote_count: o.votes,
        release_date: o.year ? o.year + '-01-01' : '', first_air_date: series && o.year ? o.year + '-01-01' : undefined, year: o.year,
        overviewAr: o.overviewAr, overviewEn: o.overviewEn,
        original_language: series ? 'en' : 'en', genre_ids: [],
        _free: true, _local: true, _seasons: series ? o.seasons : null,
        _servers: series ? (firstEp?.servers || []) : o.servers,
        _subs: series ? (firstEp?.subtitles || []) : (o.subtitles || []),
        license: o.license, original_title: o.originalTitle,
        _genresAr: o.genresAr, _genresEn: o.genresEn,
        _runtime: o.runtime, _tagline: o.taglineAr,
        _episodeCount: series ? o.seasons.reduce((n, s) => n + (s.episodes || []).length, 0) : 0,
        _seasonCount: series ? o.seasons.length : 0,
      };
      if (o.tmdbId) freeByTmdb.set(String(o.tmdbId), o);
      catalog.set(keyOf(item), item);
      return item;
    });
  }

  function minify(item) {
    return {
      id: item.id, tmdbId: item.tmdbId, media_type: typeOf(item),
      title: item.title, name: item.name, original_title: item.original_title, original_name: item.original_name,
      names: item.names, poster_path: item.poster_path, backdrop_path: item.backdrop_path,
      vote_average: item.vote_average, vote_count: item.vote_count,
      release_date: item.release_date, first_air_date: item.first_air_date, year: item.year,
      overview: item.overview, overviewAr: item.overviewAr, overviewEn: item.overviewEn,
      original_language: item.original_language, genre_ids: item.genre_ids,
      _free: item._free, _local: item._local, _servers: item._servers, _subs: item._subs, license: item.license,
      _genresAr: item._genresAr, _genresEn: item._genresEn, _runtime: item._runtime,
      _seasons: item._seasons, _episodeCount: item._episodeCount, _seasonCount: item._seasonCount, _tagline: item._tagline,
    };
  }

  function isFavorite(item) {
    return state.favorites.some(x => String(x.id) === String(item.id) && typeOf(x) === typeOf(item));
  }
  function toggleFavorite(item, silent) {
    const idx = state.favorites.findIndex(x => String(x.id) === String(item.id) && typeOf(x) === typeOf(item));
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
      if (!silent) toast(t('saved') === '—' ? '' : (state.lang === 'ar' ? 'أزلناه من قائمتك' : 'Removed from your list'));
      sendActivity('أزال من المفضلة', titleOf(item));
    } else {
      state.favorites.unshift(minify(item));
      state.favorites = state.favorites.slice(0, 200);
      if (!silent) toast(state.lang === 'ar' ? 'أُضيف إلى قائمتك' : 'Added to your list', 'ok');
      sendActivity('أضاف للمفضلة', titleOf(item));
    }
    save();
    updateSaveButtons();
    updateLibraryCounts();
    renderContinue();
    return idx < 0;
  }
  function updateSaveButtons() {
    $$('[data-save-key]').forEach(b => {
      const item = getItem(b.dataset.saveKey);
      if (!item) return;
      const on = isFavorite(item);
      b.classList.toggle('on', on);
      const label = (b.dataset.saveLabel || '').trim();
      b.innerHTML = label
        ? `${icon(on ? 'heart-fill' : 'plus')}<span>${on ? t('saved') : label}</span>`
        : icon(on ? 'heart-fill' : 'plus');
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? t('saved') : t('add');
    });
    if (heroItems[heroIndex] && $('#heroSave')) {
      const on = isFavorite(heroItems[heroIndex]);
      $('#heroSave').innerHTML = icon(on ? 'heart-fill' : 'plus');
      $('#heroSave').title = on ? t('saved') : t('add');
      $('#heroSave').classList.toggle('gold-on', on);
    }
  }

  function setHistory(item, progress, meta = null) {
    const key = keyOf(item);
    const pct = Math.max(1, Math.min(99, Math.round(progress || 0)));
    const prev = state.history.find(x => x.key === key);
    const info = meta || (prev ? { season: prev.season, episode: prev.episode, episodeTitle: prev.episodeTitle, position: prev.position, duration: prev.duration, remaining: prev.remaining } : {});
    state.history = state.history.filter(x => x.key !== key);
    state.history.unshift({
      key,
      item: minify(item),
      progress: pct,
      at: Date.now(),
      season: info.season ?? null,
      episode: info.episode ?? null,
      episodeTitle: info.episodeTitle || '',
      position: Number.isFinite(info.position) ? Math.round(info.position) : 0,
      duration: Number.isFinite(info.duration) ? Math.round(info.duration) : 0,
      remaining: Number.isFinite(info.remaining) ? Math.round(info.remaining) : 0,
      episodeCount: Number(info.episodeCount) || 0,
    });
    state.history = state.history.slice(0, 40);
    saveSoon();
    renderContinue();
    updateLibraryCounts();
  }
  function watchProgressMeta() {
    const v = video();
    const duration = Number(v?.duration) || 0;
    const position = Number(v?.currentTime) || 0;
    const eps = watch.season?.episodes || [];
    return {
      season: Number(watch.season?.number) || null,
      episode: Number(watch.episode?.number) || null,
      episodeTitle: watch.episode?.title || watch.episode?.name || '',
      position,
      duration,
      remaining: duration ? Math.max(0, Math.round(duration - position)) : 0,
      episodeCount: eps.length || episodeCount(watch.item),
    };
  }

  /* ---------------- ui helpers ---------------- */
  function toast(msg, kind = '') {
    if (!msg) return;
    const wrap = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = `${icon(kind === 'err' ? 'alert' : kind === 'ok' ? 'check' : 'spark')}<span>${esc(msg)}</span>`;
    wrap.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 2600);
  }
  let overlayStack = [];
  function syncBodyLock() {
    const shouldLock = overlayStack.length > 0 || animePageOpen();
    document.body.classList.toggle('locked', shouldLock);
  }
  function openOverlay(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    overlayStack = overlayStack.filter(x => x !== id);
    overlayStack.push(id);
    syncBodyLock();
    hidePosterPop(true);
    pauseHero();
    closeMenus();
  }
  function closeOverlay(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    overlayStack = overlayStack.filter(x => x !== id);
    if (id === 'watchOverlay') stopPlayer();
    if (id === 'detailOverlay') detailData = null;
    syncBodyLock();
    resumeHero();
  }
  function closeTopOverlay() {
    const id = overlayStack[overlayStack.length - 1];
    if (!id) return false;
    if (id === 'watchOverlay' && document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return true; }
    closeOverlay(id);
    return true;
  }
  function closeMenus() {
    $('#settingsMenu')?.classList.remove('open');
    $('#langMenu')?.classList.remove('open');
  }
  function goHome() {
    hidePosterPop(true);
    closeMenus();
    closeNiceSelects();
    if (animePageOpen()) closeAnime();
    [...overlayStack].reverse().forEach(id => closeOverlay(id));
    overlayStack = [];
    document.body.classList.remove('anime-open');
    syncBodyLock();
    const markHome = () => {
      $$('.nav-main button').forEach(b => b.classList.toggle('active', b.dataset.scroll === 'home'));
      $$('.bottom-nav button').forEach(b => b.classList.toggle('on', b.dataset.scroll === 'home'));
    };
    markHome();
    requestAnimationFrame(markHome);
    setTimeout(markHome, 700);
    const target = document.getElementById('home');
    if (target) target.scrollIntoView({ behavior: state.prefs.motion ? 'auto' : 'smooth', block: 'start' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
    if (location.hash) { try { history.replaceState(null, '', location.pathname + location.search); } catch {} }
    resumeHero();
  }
  function anyPlayerMenuOpen() {
    return ['#settingsMenu', '#langMenu'].some(sel => $(sel)?.classList.contains('open'));
  }

  /* ---------------- modern season picker ---------------- */
  const niceRegistry = new Map();
  function refreshNiceSelect(wrap, select) {
    if (!wrap || !select) return;
    const opts = Array.from(select.options || []);
    const current = opts.find(o => o.selected) || opts[0] || null;
    const label = wrap.querySelector('.ns-label');
    if (label) label.textContent = current ? current.textContent.trim() : '';
    const menu = wrap.querySelector('.nice-select-menu');
    if (!menu) return;
    menu.innerHTML = opts.map(o => `<button type="button" class="ns-option${o.selected ? ' on' : ''}" role="option" aria-selected="${o.selected}" data-nice-value="${esc(o.value)}">
        <span>${esc(o.textContent.trim())}</span>${icon('check')}
      </button>`).join('');
    wrap.classList.toggle('disabled', !opts.length || select.disabled);
  }
  function enhanceSelect(select) {
    if (!select) return;
    const parent = select.parentElement;
    if (!parent) return;
    let wrap = parent.querySelector(`.nice-select[data-for="${select.id}"]`);
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'nice-select';
      wrap.dataset.for = select.id;
      wrap.innerHTML = `<button type="button" class="nice-select-btn" aria-haspopup="listbox" aria-expanded="false">
          <span class="ns-label"></span><span class="ns-chev">${icon('chev-d')}</span>
        </button><div class="nice-select-menu" role="listbox"></div>`;
      select.classList.add('native-select-hidden');
      select.setAttribute('tabindex', '-1');
      select.setAttribute('aria-hidden', 'true');
      parent.insertBefore(wrap, select.nextSibling);
      const mo = new MutationObserver(() => refreshNiceSelect(wrap, select));
      mo.observe(select, { childList: true, subtree: true, characterData: true, attributes: true });
      niceRegistry.set(select.id, { wrap, select, mo });
    }
    refreshNiceSelect(wrap, select);
  }
  function enhanceSeasonSelects() {
    ['seasonSelect', 'freeSeasonSelect', 'watchSeasonSelect'].forEach(id => enhanceSelect(document.getElementById(id)));
  }
  function closeNiceSelects(except) {
    $$('.nice-select.open').forEach(w => { if (w !== except) { w.classList.remove('open'); w.querySelector('.nice-select-btn')?.setAttribute('aria-expanded', 'false'); } });
  }
  function chooseNiceOption(btn) {
    const wrap = btn.closest('.nice-select');
    if (!wrap) return;
    const select = document.getElementById(wrap.dataset.for);
    if (!select) return;
    select.value = btn.dataset.niceValue;
    if (select.value !== btn.dataset.niceValue) {
      const opt = Array.from(select.options).find(o => o.value === btn.dataset.niceValue);
      if (opt) opt.selected = true;
    }
    refreshNiceSelect(wrap, select);
    wrap.classList.remove('open');
    wrap.querySelector('.nice-select-btn')?.setAttribute('aria-expanded', 'false');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* ---------------- cards ---------------- */
  function genreNames(item) {
    if (item._genresAr) return state.lang === 'ar' ? item._genresAr : item._genresEn;
    const ids = item.genre_ids || [];
    const list = (typeOf(item) === 'tv' ? genres.tv : genres.movie) || [];
    return ids.map(id => (list.find(g => g.id === id) || {}).name).filter(Boolean);
  }
  let genres = { movie: [], tv: [] };

  function cardHTML(item, opts = {}) {
    if (!item) return '';
    const it = register(item);
    const key = keyOf(it);
    const title = titleOf(it);
    const year = dateOf(it);
    const rating = Number(it.vote_average || 0);
    const free = isFree(it);
    const progress = state.history.find(x => x.key === key)?.progress || 0;
    const gn = genreNames(it).slice(0, 2).join(' · ');
    const rank = opts.rank ? `<span class="c-badge rank">#${opts.rank}</span>` : '';
    const typeBadge = opts.mixed ? `<span class="c-badge type">${typeLabel(it)}</span>` : '';
    const eps = episodeCount(it);
    const subBadge = free && hasArabicSubs(it._subs) ? `<span class="c-badge ar">AR</span>` : (free && hasAnySubs(it._subs) ? `<span class="c-badge type">CC</span>` : '');
    const serverCount = free ? (it._servers || []).length : 0;
    const subline = eps ? `${t('series')} · ${countLabel(eps, 'ep', 'eps')}` : typeLabel(it);
    return `<article class="card${eps ? ' is-series' : ''}" data-key="${key}" tabindex="0" role="button" aria-label="${esc(title)}">
      <div class="card-poster">
        <img loading="lazy" decoding="async" src="${img(it.poster_path, 'w342')}" alt="${esc(title)}" onerror="this.src='${PLACEHOLDER}'">
        <div class="card-shade"></div>
        <div class="card-badges">
          ${rating > 0 ? `<span class="c-badge rating">${icon('star')}${rating.toFixed(1)}</span>` : ''}
          ${subBadge}${typeBadge}${rank}
        </div>
        <div class="card-hover">
          <div class="hover-actions">
            <button class="ha-btn play" data-act="card-watch" aria-label="${t('watch')}">${icon('play')}</button>
            <button class="ha-btn" data-act="card-save" data-save-key="${key}" aria-label="${t('add')}">${icon(isFavorite(it) ? 'heart-fill' : 'plus')}</button>
            <button class="ha-btn" data-act="card-info" aria-label="${t('details')}">${icon('info')}</button>
          </div>
          <div class="hover-meta">${esc(gn || typeLabel(it))}</div>
          ${free ? `<div class="hover-servers">${icon('server')}${num(serverCount)} ${state.lang === 'ar' ? (serverCount === 1 ? 'سيرفر' : 'سيرفرات') : (serverCount === 1 ? 'server' : 'servers')}${eps ? ` · ${countLabel(eps, 'ep', 'eps')}` : ''}</div>` : ''}
        </div>
        <div class="preview-slot"></div>
        ${progress ? `<div class="card-progress"><i style="width:${progress}%"></i></div>` : ''}
      </div>
      <div class="card-title">${esc(title)}</div>
      <div class="card-sub">${year ? `<span class="num">${year}</span>` : ''}${year ? '<i class="dot-sep"></i>' : ''}<span>${esc(subline)}</span>${rating > 0 ? `<span class="star" style="margin-inline-start:auto">${icon('star')}${rating.toFixed(1)}</span>` : ''}</div>
    </article>`;
  }

  function skeletonRow(n = 6) {
    return Array.from({ length: n }, () => '<div class="sk-card"><div class="skeleton"></div><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>').join('');
  }
  function renderRow(id, items, opts = {}) {
    const el = document.getElementById(id);
    if (!el) return;
    const list = (items || []).filter(x => x && (x.poster_path || x.backdrop_path || x.names));
    el.innerHTML = list.length ? list.map((x, i) => cardHTML(x, { ...opts, rank: opts.rank ? i + 1 : 0 })).join('')
      : `<div class="empty">${icon('film')}<b>${t('empty')}</b></div>`;
    updateSaveButtons();
  }

  /* ---------------- hero ---------------- */
  let heroToken = 0;
  function setHero(i, manual = false) {
    if (!heroItems.length) return;
    heroIndex = (i + heroItems.length) % heroItems.length;
    const x = register(heroItems[heroIndex]);
    if (!x) return;
    const bgA = $('#heroBgA'), bgB = $('#heroBgB');
    if (!bgA || !bgB) return;
    const target = bgA.classList.contains('on') ? bgB : bgA;
    const other = target === bgA ? bgB : bgA;
    const url = img(x.backdrop_path || x.poster_path, 'original');
    const token = ++heroToken;

    const swap = () => {
      if (token !== heroToken) return;
      target.style.backgroundImage = `url("${url}")`;
      target.classList.remove('on');
      // Two frames: commit the new background, then fade it in over the old
      // one. This removes the flash that happened when src and fade were
      // scheduled in the same frame.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (token !== heroToken) return;
        if (!bgA.classList.contains('on') && !bgB.classList.contains('on')) bgA.classList.add('on');
        target.classList.add('on');
        other.classList.remove('on');
      }));
      paintHeroContent(x);
    };

    // Preload the full backdrop before swapping so the layer is never blank.
    const pre = new Image();
    let settled = false;
    const finish = () => { if (settled) return; settled = true; swap(); };
    pre.onload = finish;
    pre.onerror = finish;
    pre.src = url;
    // Never block the hero if a remote image is slow.
    setTimeout(finish, 1200);
    startHeroTimer();
  }
  function paintHeroContent(x) {
    const content = $('#heroContent');
    if (!content) return;
    content.classList.remove('enter');
    void content.offsetWidth;
    content.classList.add('enter');
    $('#heroTitle').innerHTML = `<span class="grad">${esc(titleOf(x))}</span>`;
    $('#heroOverview').textContent = overviewOf(x) || (state.lang === 'ar' ? 'حكاية جديدة تنتظرك على مرناه.' : 'A new story is waiting for you.');
    const rating = Number(x.vote_average || 0).toFixed(1);
    const year = dateOf(x);
    const gn = genreNames(x).slice(0, 2).join(' · ');
    $('#heroMeta').innerHTML = `
      ${Number(x.vote_average) > 0 ? `<span class="pill gold">${icon('star')}<b class="num">${rating}</b></span>` : ''}
      ${year ? `<span class="pill num">${year}</span>` : ''}
      <span class="pill">${typeLabel(x)}</span>
      ${gn ? `<span class="pill">${esc(gn)}</span>` : ''}`;
    $('#heroKicker').textContent = state.lang === 'ar' ? 'اختيار مرناه لهذا اليوم' : "Marnah's pick of the day";
    $('#heroPlay').innerHTML = `${icon('play')}<span>${t('watch')}</span>`;
    $('#heroPlay').dataset.key = keyOf(x);
    $('#heroTrailer').dataset.key = keyOf(x);
    $('#heroSave').dataset.key = keyOf(x);
    updateSaveButtons();
    const facts = [];
    if (x._runtime) facts.push([t('runtime'), runtimeText(x._runtime)]);
    if (x.original_language) facts.push([t('language'), langName(x.original_language)]);
    if (x.vote_count) facts.push([t('votes'), num(x.vote_count)]);
    facts.push([state.lang === 'ar' ? 'الوجهة' : 'Destination', isFree(x) ? (state.lang === 'ar' ? 'مكتبة مرناه' : 'Marnah library') : (state.lang === 'ar' ? 'مصادر خارجية' : 'External sources')]);
    $('#heroFacts').innerHTML = facts.map(([k, v]) => `<div class="hero-fact"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');

    $('#heroDots').innerHTML = heroItems.slice(0, 7).map((_, n) => `<i class="${n === heroIndex ? 'on' : ''}" data-hero="${n}" role="button" aria-label="slide ${n + 1}"></i>`).join('');
    $('#heroSide').innerHTML = heroItems.slice(0, 5).map((h, n) => `<div class="hero-thumb ${n === heroIndex ? 'on' : ''}" data-hero="${n}" role="button" aria-label="${esc(titleOf(h))}"><img src="${img(h.poster_path, 'w185')}" alt=""></div>`).join('');
  }
  function startHeroTimer() {
    stopHeroTimer();
    if (!heroItems.length) return;
    const dur = 9000;
    let start = performance.now();
    const tick = now => {
      if (document.hidden || overlayStack.length) { start = now; heroRaf = requestAnimationFrame(tick); return; }
      const p = Math.min(1, (now - start) / dur);
      const bar = $('#heroAuto');
      if (bar) bar.style.width = (p * 100) + '%';
      if (p >= 1) { setHero(heroIndex + 1); return; }
      heroRaf = requestAnimationFrame(tick);
    };
    heroRaf = requestAnimationFrame(tick);
  }
  function stopHeroTimer() { if (heroRaf) cancelAnimationFrame(heroRaf); heroRaf = null; }
  function pauseHero() { stopHeroTimer(); }
  function resumeHero() { if (!overlayStack.length) startHeroTimer(); }

  async function loadHero() {
    try {
      const d = await getTrending();
      const list = (d.results || []).filter(x => x.media_type !== 'person' && x.backdrop_path);
      const freeBackdrops = freeItems.filter(x => x.backdrop_path).slice(0, 3);
      const general = list.slice(0, 7);
      heroItems = general.length >= 4 ? general : [...general, ...freeBackdrops].slice(0, 7);
      if (!heroItems.length) heroItems = list.slice(0, 7);
      if (heroItems.length) setHero(0);
      else fallbackHero();
    } catch (e) {
      showOffline();
      fallbackHero();
    }
  }
  function fallbackHero() {
    heroItems = freeItems.slice(0, 7);
    if (heroItems.length) setHero(0);
    else {
      $('#heroTitle').innerHTML = '<span class="grad">مرناه</span>';
      $('#heroMeta').innerHTML = `<span class="pill">${typeLabel({ media_type: 'movie' })}</span>`;
    }
  }

  /* ---------------- rows ---------------- */
  const rowLoaded = {};
  // Curated Best Picture winners, newest first. Fetched by id so the row is
  // always stable across language and cache states.
  const OSCAR_IDS = [872585, 545611, 581734, 776503, 496243, 490132, 399055, 376867, 314365, 194662, 76203, 68734, 45269, 12405, 6977, 1422, 98, 597, 424, 238, 13, 274, 33, 240];
  const DECADES = [
    { id: 'decade90Row', start: 1990, end: 1999 },
    { id: 'decade00Row', start: 2000, end: 2009 },
    { id: 'decade10Row', start: 2010, end: 2019 },
    { id: 'decade20Row', start: 2020, end: 2029 },
  ];
  async function decadeItems(start, end) {
    const d = await tmdb('/discover/movie', {
      sort_by: 'vote_count.desc', page: 1, include_adult: false, 'vote_average.gte': 7.4,
      'primary_release_date.gte': `${start}-01-01`, 'primary_release_date.lte': `${end}-12-31`,
    });
    return (d.results || []).filter(x => x.poster_path).slice(0, 20);
  }
  function uniqueTitles(list, cap = 24) {
    const seen = new Set();
    const out = [];
    for (const item of list || []) {
      if (!item || !item.id || (!item.poster_path && !item.backdrop_path)) continue;
      const key = `${item.media_type || (item.first_air_date ? 'tv' : 'movie')}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= cap) break;
    }
    return out;
  }
  const rowLoaders = {
    popularRow: async () => {
      const d = await tmdb('/trending/movie/week');
      const list = (d.results || []).slice(0, 20);
      renderRow('popularRow', list, { mixed: false });
      $('#popularCount').textContent = num(list.length);
    },
    showsRow: async () => {
      const d = await tmdb('/trending/tv/week');
      renderRow('showsRow', (d.results || []).slice(0, 20));
    },
    arabicRow: async () => {
      const [m, s] = await Promise.all([
        tmdb('/discover/movie', { with_original_language: 'ar', sort_by: 'popularity.desc', 'vote_count.gte': 5, page: 1 }),
        tmdb('/discover/tv', { with_original_language: 'ar', sort_by: 'popularity.desc', 'vote_count.gte': 1, page: 1 }),
      ]);
      const list = [...(s.results || []), ...(m.results || [])];
      renderRow('arabicRow', list.slice(0, 20), { mixed: true });
    },
    topRow: async () => {
      const d = await tmdb('/movie/top_rated');
      renderRow('topRow', (d.results || []).slice(0, 20), { rank: true });
    },
    upcomingRow: async () => {
      const d = await tmdb('/movie/upcoming');
      renderRow('upcomingRow', (d.results || []).filter(x => x.poster_path).slice(0, 20));
    },
    hiddenGemsRow: async () => {
      const d = await tmdb('/discover/movie', {
        sort_by: 'vote_average.desc', page: 1, include_adult: false,
        'vote_count.gte': 250, 'vote_count.lte': 14000, 'vote_average.gte': 7.7,
        'primary_release_date.gte': '1980-01-01',
      });
      renderRow('hiddenGemsRow', uniqueTitles(d.results || [], 24));
    },
    worldCinemaRow: async () => {
      const langs = ['ja', 'fr', 'ko', 'es', 'it', 'hi', 'tr', 'de'];
      const pages = await Promise.all(langs.map(lang => tmdb('/discover/movie', {
        with_original_language: lang, sort_by: 'popularity.desc', page: 1,
        include_adult: false, 'vote_count.gte': 40,
      }).catch(() => null)));
      const merged = [];
      pages.forEach(page => (page?.results || []).slice(0, 5).forEach(item => merged.push(item)));
      renderRow('worldCinemaRow', uniqueTitles(merged, 40));
    },
    shortFilmsRow: async () => {
      // TMDB discover has no runtime filter; this curated keyword reliably
      // surfaces shorts, specials, and anthology segments under an hour.
      const d = await tmdb('/discover/movie', {
        sort_by: 'popularity.desc', page: 1, include_adult: false,
        with_keywords: '263548', 'vote_count.gte': 10,
      });
      renderRow('shortFilmsRow', uniqueTitles(d.results || [], 24));
    },
    animeRow: async () => {
      const pages = [1, 2, 3];
      const [movies, shows] = await Promise.all([
        Promise.all(pages.map(page => tmdb('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 30 }).catch(() => null))),
        Promise.all(pages.map(page => tmdb('/discover/tv', { with_genres: '16', sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 10 }).catch(() => null))),
      ]);
      const list = [
        ...shows.flatMap(d => d?.results || []).map(x => ({ ...x, media_type: 'tv' })),
        ...movies.flatMap(d => d?.results || []).map(x => ({ ...x, media_type: 'movie' })),
      ];
      renderRow('animeRow', uniqueTitles(list, 72), { mixed: true });
    },
    oscarsRow: async () => {
      const results = await Promise.all(OSCAR_IDS.slice(0, 18).map(id => tmdb(`/movie/${id}`).catch(() => null)));
      renderRow('oscarsRow', results.filter(Boolean).slice(0, 18), {});
    },
  };
  for (const d of DECADES) {
    rowLoaders[d.id] = async () => renderRow(d.id, await decadeItems(d.start, d.end), {});
  }
  async function runRow(id) {
    if (rowLoaded[id]) return;
    rowLoaded[id] = true;
    try { await rowLoaders[id](); }
    catch (e) {
      rowLoaded[id] = false;
      const el = document.getElementById(id);
      if (el) el.innerHTML = `<div class="empty">${icon('wifi-off')}<b>${state.lang === 'ar' ? 'تعذر تحميل هذا القسم' : 'Could not load this section'}</b><span>${state.lang === 'ar' ? 'تحقق من الاتصال ثم أعد المحاولة' : 'Check your connection and try again'}</span><button class="btn btn-sm" data-retry-row="${id}">${state.lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</button></div>`;
      showOffline();
    }
  }
  function observeRows() {
    if (!('IntersectionObserver' in window)) { Object.keys(rowLoaders).forEach(runRow); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        if (rowLoaders[en.target.id]) runRow(en.target.id);
      });
    }, { rootMargin: '700px 0px' });
    Object.keys(rowLoaders).forEach(id => { const el = document.getElementById(id); if (el) io.observe(el); });
  }
  function renderAllRows() {
    Object.keys(rowLoaders).forEach(runRow);
  }

  function humanRemaining(sec) {
    const s = Number(sec) || 0;
    if (!s) return '';
    if (s >= 3600) {
      const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
      return `${num(h)} ${t('hour')}${m ? ` ${num(m)} ${t('min')}` : ''}`;
    }
    const m = Math.max(1, Math.round(s / 60));
    return `${num(m)} ${t('min')}`;
  }
  function renderContinue() {
    const sec = $('#continueSection');
    const row = $('#continueRow');
    if (!sec || !row) return;
    const items = state.history
      .filter(x => x && x.item && (Number(x.progress) || 0) >= 1)
      .sort((a, b) => Number(b.at || 0) - Number(a.at || 0))
      .slice(0, 14);
    sec.classList.toggle('hidden', !items.length);
    if (!items.length) { row.innerHTML = ''; return; }
    row.innerHTML = items.map(x => {
      const it = register({ ...x.item });
      if (!it) return '';
      const key = keyOf(it);
      const pct = Math.min(99, Math.max(1, Number(x.progress) || 1));
      const ar = state.lang === 'ar';
      const epInfo = x.season && x.episode
        ? `${ar ? 'م' : 'S'}${num(x.season)} · ${ar ? 'ح' : 'E'}${num(x.episode)}`
        : '';
      const remain = humanRemaining(x.remaining);
      const remainText = remain
        ? (ar ? `متبقٍ ${remain}` : `${remain} left`)
        : (ar ? `أكملت ${num(pct)}%` : `${num(pct)}% watched`);
      let html = cardHTML(it);
      const resumeLabel = ar ? 'استئناف' : 'Resume';
      html = html
        .replace('<article class="card', `<article data-resume-key="${key}" data-resume-season="${x.season || ''}" data-resume-episode="${x.episode || ''}" class="card card-resume`)
        .replace('<div class="preview-slot"></div>', `<div class="preview-slot"></div><div class="card-progress"><i style="width:${pct}%"></i></div><div class="card-continue"><span class="cc-play">${icon('play')}</span><span class="cc-text"><b>${esc(resumeLabel)}${epInfo ? ' · ' + epInfo : ''}</b><small>${esc(remainText)}</small></span></div>`);
      return html;
    }).join('');
    updateSaveButtons();
  }

  function renderFreeRows() {
    renderCollections();
    if ($('#favCount')) updateLibraryCounts();
  }

  /* ---------------- collections / explore ---------------- */
  const COLLECTIONS = [
    { key: 'discover', icon: 'compass', title: 'اكتشف الآن', sub: 'كل الأفلام والمسلسلات', a: 'rgba(233,193,132,.24)', act: 'explore', filter: 'all' },
    { key: 'series', icon: 'tv', title: 'عوالم المسلسلات', sub: 'كل المسلسلات في مكان واحد', a: 'rgba(90,160,255,.2)', act: 'browse', browse: 'tv' },
    { key: 'classic', icon: 'clock', title: 'كنوز كلاسيكية', sub: 'نوار ورعب من الزمن الجميل', a: 'rgba(200,160,90,.2)', act: 'explore', filter: 'classic' },
    { key: 'family', icon: 'spark', title: 'عائلي وأنيميشن', sub: 'مناسب لكل الأعمار', a: 'rgba(90,220,180,.18)', act: 'explore', filter: 'family' },
    { key: 'arabic', icon: 'globe', title: 'حكايات عربية', sub: 'أفلام ومسلسلات عربية', a: 'rgba(255,120,170,.18)', act: 'browse', browse: 'arabic' },
    { key: 'top', icon: 'star', title: 'الأعلى تقييماً', sub: 'أفضل ما اختاره الجمهور', a: 'rgba(180,140,255,.18)', act: 'browse', browse: 'top' },
    { key: 'upcoming', icon: 'calendar', title: 'قادم قريباً', sub: 'ما سنشاهده لاحقاً', a: 'rgba(120,200,255,.16)', act: 'browse', browse: 'upcoming' },
  ];
  function collectionHTML() {
    return COLLECTIONS.map(c => `<button class="collection" style="--col-a:${c.a}" ${c.act === 'explore' ? `data-act="explore" data-exfilter="${c.filter}"` : `data-browse="${c.browse}"`}>
        <span class="col-ico">${icon(c.icon)}</span>
        <b>${c.title}</b><small>${c.sub}</small>
      </button>`).join('');
  }
  function renderCollections() {
    const home = $('#collectionGrid');
    const ex = $('#exploreCollections');
    const html = collectionHTML();
    if (home) home.innerHTML = html;
    if (ex) ex.innerHTML = html;
  }
  function isFamilyFree(item) {
    const g = [...(item._genresAr || []), ...(item._genresEn || [])].join(' ').toLowerCase();
    return /عائل|أنيميشن|animation|family|adventure|مغامر/.test(g);
  }
  function exploreFilter(list, filter) {
    if (filter === 'movie') return list.filter(x => typeOf(x) === 'movie');
    if (filter === 'tv') return list.filter(x => typeOf(x) === 'tv');
    if (filter === 'classic') return list.filter(x => Number(dateOf(x)) > 0 && Number(dateOf(x)) <= 1980);
    if (filter === 'animation') return list.filter(x => /أنيميشن|animation/i.test([...(x._genresAr || []), ...(x._genresEn || [])].join(' ')));
    if (filter === 'family') return list.filter(isFamilyFree);
    return list;
  }
  let exploreToken = 0;
  const exploreCache = new Map();

  let statCache = null;
  async function renderExploreStats() {
    const el = $('#exploreStats');
    if (!el) return;
    const ar = state.lang === 'ar';
    if (!statCache) {
      try {
        const [mv, tv] = await Promise.all([
          tmdb('/discover/movie', { sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 20 }),
          tmdb('/discover/tv', { sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 5 }),
        ]);
        statCache = { movies: Number(mv?.total_results) || 0, series: Number(tv?.total_results) || 0 };
      } catch { statCache = { movies: 0, series: 0 }; }
    }
    const fmt = n => (n ? new Intl.NumberFormat(ar ? 'ar-EG' : 'en-US').format(n) : '—');
    // TMDB caps discover totals at 20,001; present that honestly as a range.
    const fmtStat = n => (n >= 20000 ? (ar ? '+٢٠ ألف' : '20K+') : (n ? '+' + fmt(n) : '—'));
    const total = statCache.movies + statCache.series;
    const fmtTotal = total >= 40000 ? (ar ? '+٤٠ ألف' : '40K+') : (total ? '+' + fmt(total) : '—');
    const countPairs = [
      ['#loginStatMovies', '#heroStatMovies', '#searchStatMovies', fmtStat(statCache.movies)],
      ['#loginStatSeries', '#heroStatSeries', '#searchStatSeries', fmtStat(statCache.series)],
      ['#loginStatTitles', '#heroStatTitles', '#searchStatTitles', fmtTotal],
    ];
    countPairs.forEach(([loginSel, heroSel, searchSel, value]) => {
      [loginSel, heroSel, searchSel].forEach(sel => {
        const node = $(sel);
        if (node) node.textContent = value;
      });
    });
    el.innerHTML = [
      [fmtStat(statCache.movies), ar ? 'فيلم للاكتشاف' : 'movies to explore'],
      [fmtStat(statCache.series), ar ? 'مسلسل للاكتشاف' : 'series to explore'],
      [fmtTotal, ar ? 'عنوان في مرناه' : 'titles on Marnah'],
      [fmt(freeItems.length), ar ? 'في مكتبة مرناه' : 'in the Marnah library'],
    ].map(([b, s]) => `<div class="ex-stat"><b>${b}</b><small>${s}</small></div>`).join('');
  }

  function dedupeExplore(list, limit = 48) {
    const seen = new Set();
    return list.filter(x => {
      if (!x || !x.id || x.media_type === 'person') return false;
      if (!x.poster_path && !x.backdrop_path) return false;
      const key = keyOf({ ...x, media_type: x.media_type || (x.first_air_date || x.name ? 'tv' : 'movie') });
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, limit);
  }

  function exploreSkeleton(n = 12) {
    return Array.from({ length: n }, () => `<div class="sk-card" style="width:100%;flex:none"><div class="skeleton"></div><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>`).join('');
  }

  async function fetchExplore(filter) {
    const cacheKey = `${state.lang}:${filter}`;
    if (exploreCache.has(cacheKey)) return exploreCache.get(cacheKey);

    const normalize = (arr, fallback) => (arr || []).map(x => ({
      ...x,
      media_type: x.media_type || (x.first_air_date || x.name ? 'tv' : fallback || 'movie'),
    }));

    let list = [];
    if (filter === 'all') {
      const data = await Promise.all([1, 2].map(page => tmdb('/trending/all/week', { page })));
      list = data.flatMap(d => normalize(d.results, 'movie')).filter(x => x.media_type !== 'person');
    } else if (filter === 'movie') {
      const data = await Promise.all([1, 2].map(page => tmdb('/discover/movie', { sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 20 })));
      list = data.flatMap(d => normalize(d.results, 'movie'));
    } else if (filter === 'tv') {
      const data = await Promise.all([1, 2].map(page => tmdb('/discover/tv', { sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 5 })));
      list = data.flatMap(d => normalize(d.results, 'tv'));
    } else if (filter === 'arabic') {
      const [m, s] = await Promise.all([
        tmdb('/discover/movie', { with_original_language: 'ar', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 3 }),
        tmdb('/discover/tv', { with_original_language: 'ar', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 1 }),
      ]);
      list = [...normalize(m.results, 'movie'), ...normalize(s.results, 'tv')];
    } else if (filter === 'classic') {
      const data = await Promise.all([1, 2].map(page => tmdb('/discover/movie', { sort_by: 'vote_count.desc', page, include_adult: false, 'vote_average.gte': 7, 'primary_release_date.lte': '1980-12-31' })));
      list = data.flatMap(d => normalize(d.results, 'movie'));
    } else if (filter === 'animation') {
      const [m, s] = await Promise.all([
        tmdb('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 20 }),
        tmdb('/discover/tv', { with_genres: '16', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 5 }),
      ]);
      list = [...normalize(m.results, 'movie'), ...normalize(s.results, 'tv')];
    } else if (filter === 'family') {
      const [m, s] = await Promise.all([
        tmdb('/discover/movie', { with_genres: '10751', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 20 }),
        tmdb('/discover/tv', { with_genres: '10751', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 5 }),
      ]);
      list = [...normalize(m.results, 'movie'), ...normalize(s.results, 'tv')];
    }

    const local = filter === 'arabic'
      ? freeItems.filter(x => String(x.original_language || '').toLowerCase() === 'ar')
      : exploreFilter(freeItems, filter);
    const out = dedupeExplore([...list, ...local], 48);
    exploreCache.set(cacheKey, out);
    return out;
  }

  async function renderExplore(filter = 'all') {
    const grid = $('#exploreGrid');
    if (!grid) return;
    const token = ++exploreToken;
    $$('#exploreFilters .chip').forEach(c => c.classList.toggle('on', c.dataset.exfilter === filter));
    if ($('#exploreCount')) $('#exploreCount').textContent = state.lang === 'ar' ? 'جارٍ التحميل…' : 'Loading…';
    grid.innerHTML = exploreSkeleton(12);
    try {
      const list = await fetchExplore(filter);
      if (token !== exploreToken) return;
      grid.innerHTML = list.length ? list.map(x => cardHTML(x)).join('') : `<div class="empty" style="grid-column:1/-1">${icon('film')}<b>${state.lang === 'ar' ? 'لا توجد عناوين في هذا التصنيف بعد' : 'Nothing in this category yet'}</b><span>${state.lang === 'ar' ? 'جرّب تصنيفاً آخر أو تصفح المجموعات.' : 'Try another category.'}</span></div>`;
      if ($('#exploreCount')) $('#exploreCount').textContent = `${num(list.length)} ${state.lang === 'ar' ? 'عنوان' : 'titles'}`;
      updateSaveButtons();
    } catch {
      if (token !== exploreToken) return;
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${icon('wifi-off')}<b>${state.lang === 'ar' ? 'تعذر تحميل العناوين' : 'Could not load titles'}</b><span>${state.lang === 'ar' ? 'تحقق من الاتصال ثم أعد المحاولة.' : 'Check your connection and try again.'}</span><button class="btn btn-sm" data-act="explore" data-exfilter="${filter}">${state.lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</button></div>`;
      if ($('#exploreCount')) $('#exploreCount').textContent = '';
      showOffline();
    }
  }

  function openExplore(filter = 'all') {
    openOverlay('exploreOverlay');
    renderCollections();
    renderExploreStats();
    renderExplore(filter);
  }

  /* ---------------- anime (independent full page) ---------------- */
  const animeState = { filter: 'all', page: 0, items: [], total: 0, token: 0, busy: false };
  const ANIME_LIMIT = 600;
  function animePageOpen() { const p = $('#animePage'); return Boolean(p && !p.hidden); }
  function openAnime() {
    const page = $('#animePage');
    if (!page) return;
    page.hidden = false;
    document.body.classList.add('anime-open');
    syncBodyLock();
    hidePosterPop(true);
    pauseHero();
    renderAnimeStats();
    animeState.page = 0;
    animeState.items = [];
    renderAnime(true, 'all');
    observeAnimeMore();
    page.scrollTop = 0;
  }
  function closeAnime() {
    const page = $('#animePage');
    if (!page) return;
    page.hidden = true;
    document.body.classList.remove('anime-open');
    syncBodyLock();
    resumeHero();
  }
  async function animeFetch(filter, page) {
    if (filter === 'movie') {
      const d = await tmdb('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 30 });
      return { items: (d.results || []).map(x => ({ ...x, media_type: 'movie' })), total: d.total_results || 0 };
    }
    const genre = String(filter).includes('-') ? String(filter).split('-')[1] : '';
    const withGenres = genre ? `16,${genre}` : '16';
    const [tv, mv] = await Promise.all([
      tmdb('/discover/tv', { with_genres: withGenres, sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 5 }),
      genre ? Promise.resolve({ results: [], total_results: 0 })
        : tmdb('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc', page, include_adult: false, 'vote_count.gte': 30 }),
    ]);
    const items = [...(tv.results || []).map(x => ({ ...x, media_type: 'tv' })), ...(mv.results || []).map(x => ({ ...x, media_type: 'movie' }))];
    return { items, total: (tv.total_results || 0) + (mv.total_results || 0) };
  }
  async function renderAnime(reset = false, filter) {
    const grid = $('#animeGrid');
    if (!grid) return;
    const ar = state.lang === 'ar';
    if (reset) {
      animeState.filter = filter || $('#animeFilters .chip.on')?.dataset.anime || 'all';
      animeState.page = 0; animeState.items = []; animeState.total = 0;
      $$('#animeFilters .chip').forEach(c => c.classList.toggle('on', c.dataset.anime === animeState.filter));
      grid.innerHTML = exploreSkeleton(18);
      $('#animeMoreBtn')?.classList.add('hidden');
    }
    if (animeState.busy) return;
    animeState.busy = true;
    const token = ++animeState.token;
    try {
      const start = animeState.page + 1;
      const batch = reset ? [start, start + 1, start + 2, start + 3] : [start, start + 1, start + 2];
      const pages = await Promise.all(batch.map(page => animeFetch(animeState.filter, page).catch(() => null)));
      if (token !== animeState.token) return;
      const valid = pages.filter(Boolean);
      if (!valid.length) throw new Error('anime pages failed');
      animeState.page = start + batch.length - 1;
      animeState.total = Math.max(animeState.total, ...valid.map(p => Number(p.total) || 0));
      const seen = new Set(animeState.items.map(keyOf));
      const fresh = [];
      for (const x of valid.flatMap(p => p.items || [])) {
        if (!x.poster_path) continue;
        const key = keyOf(x);
        if (seen.has(key)) continue;
        seen.add(key);
        fresh.push(x);
        if (animeState.items.length + fresh.length >= ANIME_LIMIT) break;
      }
      animeState.items = animeState.items.concat(fresh).slice(0, ANIME_LIMIT);
      grid.innerHTML = animeState.items.length
        ? animeState.items.map(x => cardHTML(x)).join('')
        : `<div class="empty" style="grid-column:1/-1">${icon('torii')}<b>${ar ? 'لا يوجد أنمي في هذا التصنيف بعد' : 'No anime in this category yet'}</b><span>${ar ? 'جرّب تصنيفاً آخر.' : 'Try another category.'}</span></div>`;
      if ($('#animeCount')) $('#animeCount').textContent = `${num(animeState.items.length)} / ${num(Math.max(animeState.total || animeState.items.length, animeState.items.length))}`;
      $('#animeMoreBtn')?.classList.toggle('hidden', animeState.items.length >= Math.min(ANIME_LIMIT, animeState.total || ANIME_LIMIT));
      updateSaveButtons();
    } catch {
      if (token !== animeState.token) return;
      if (!animeState.items.length) grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${icon('wifi-off')}<b>${ar ? 'تعذر تحميل الأنمي' : 'Could not load anime'}</b><span>${ar ? 'تحقق من الاتصال ثم أعد المحاولة.' : 'Check your connection and try again.'}</span><button class="btn btn-sm" data-retry-anime="1">${ar ? 'إعادة المحاولة' : 'Retry'}</button></div>`;
      showOffline();
    } finally {
      animeState.busy = false;
    }
  }
  function observeAnimeMore() {
    const btn = $('#animeMoreBtn'), root = $('#animePage');
    if (!btn || !root || btn.dataset.observed) return;
    btn.dataset.observed = '1';
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(entries => {
      if (!entries.some(en => en.isIntersecting) || btn.classList.contains('hidden')) return;
      clearTimeout(btn._autoTimer);
      btn._autoTimer = setTimeout(() => { if (animePageOpen() && !animeState.busy) renderAnime(false); }, 350);
    }, { root, rootMargin: '900px 0px' });
    io.observe(btn);
  }
  async function renderAnimeStats() {
    const el = $('#animeStats');
    if (!el) return;
    const ar = state.lang === 'ar';
    try {
      const [tv, mv] = await Promise.all([
        tmdb('/discover/tv', { with_genres: '16', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 5 }),
        tmdb('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc', page: 1, include_adult: false, 'vote_count.gte': 30 }),
      ]);
      const total = (tv.total_results || 0) + (mv.total_results || 0);
      const fmt = n => new Intl.NumberFormat(ar ? 'ar-EG' : 'en-US').format(n || 0);
      el.innerHTML = `
        <div><b>${fmt(total)}</b><small>${ar ? 'عنوان أنمي' : 'anime titles'}</small></div>
        <div><b>${fmt(tv.total_results)}</b><small>${ar ? 'مسلسل' : 'series'}</small></div>
        <div><b>${fmt(mv.total_results)}</b><small>${ar ? 'فيلم' : 'films'}</small></div>`;
    } catch {}
  }

  /* ---------------- moods ---------------- */
  const MOODS = [
    { id: 28, icon: 'flame', title: 'أكشن ونار', sub: 'مطاردات وانفجارات', a: 'rgba(255,92,92,.22)' },
    { id: 35, icon: 'smile', title: 'ضحك بلا توقف', sub: 'كوميديا تخفف اليوم', a: 'rgba(255,205,90,.2)' },
    { id: 18, icon: 'heart', title: 'دراما تلمس القلب', sub: 'حكايات تبقى معك', a: 'rgba(180,120,255,.2)' },
    { id: 27, icon: 'ghost', title: 'رعب بعد منتصف الليل', sub: 'لا تشاهدها وحدك', a: 'rgba(120,60,200,.22)' },
    { id: 10749, icon: 'heart-fill', title: 'حب وغرام', sub: 'لليالي الهادئة', a: 'rgba(255,120,170,.2)' },
    { id: 878, icon: 'rocket', title: 'خيال علمي', sub: 'مستقبلات وعوالم أخرى', a: 'rgba(80,160,255,.2)' },
    { id: 16, icon: 'palette', title: 'أنيميشن للعائلة', sub: 'لكل الأعمار', a: 'rgba(90,220,190,.18)' },
    { id: 9648, icon: 'search', title: 'غموض وجريمة', sub: 'حتى آخر دقيقة', a: 'rgba(160,200,90,.18)' },
    { id: 99, icon: 'film', title: 'وثائقيات', sub: 'حقائق أغرب من الخيال', a: 'rgba(200,180,120,.18)' },
    { id: 10751, icon: 'home', title: 'عائلي', sub: 'مشاهدة مشتركة', a: 'rgba(255,170,90,.18)' },
  ];
  function renderMoods() {
    const grid = $('#moodGrid');
    if (!grid) return;
    grid.innerHTML = MOODS.map(m => `<button class="mood" data-mood="${m.id}" data-mood-title="${esc(m.title)}" style="--mood-a:${m.a}"><span class="m-emoji">${icon(m.icon)}</span><b>${m.title}</b><small>${m.sub}</small></button>`).join('');
  }

  /* ---------------- search ---------------- */
  const search = { q: '', type: 'all', sort: 'relevance', year: '', page: 0, total: 0, browse: null, items: [], busy: false, token: 0 };


  function openSearch(browse = null) {
    openOverlay('searchOverlay');
    const overlay = $('#searchOverlay');
    overlay?.classList.toggle('page-mode', Boolean(browse));
    search.q = '';
    search.page = 0;
    search.items = [];
    search.browse = browse;
    $('#searchInput').value = '';
    if (browse) {
      search.type = browse.type || 'all';
      $('#searchResultsWrap').hidden = false;
      $('#searchHome').hidden = true;
      renderSearchLoading(browse.label || t('results'));
      loadSearchPage(true);
    } else {
      $('#searchResultsWrap').hidden = true;
      $('#searchHome').hidden = false;
      renderSearchHome();
      setTimeout(() => $('#searchInput').focus(), 120);
    }
    $$('#typeChips .chip').forEach(c => c.classList.toggle('on', c.dataset.type === search.type));
    renderExploreStats().catch(() => {});
  }
  function renderSearchHome() {
    getTrending().then(d => {
      const list = (d.results || []).filter(x => x.media_type !== 'person').slice(0, 9);
      $('#trendingChips').innerHTML = list.map(x => `<button class="chip" data-q="${esc(titleOf(x))}">${esc(titleOf(x))}</button>`).join('');
    }).catch(() => {});
    $('#recentWrap').hidden = !state.recent.length;
    $('#recentChips').innerHTML = state.recent.map(q => `<button class="chip" data-q="${esc(q)}">${icon('clock')}${esc(q)}</button>`).join('');
    $('#freeSuggestWrap').hidden = !freeItems.length;
    $('#freeSuggestChips').innerHTML = freeItems.slice(0, 6).map(x => `<button class="chip" data-free-key="${keyOf(x)}">${icon('bolt')}${esc(titleOf(x))}</button>`).join('');
  }
  function pushRecent(q) {
    q = q.trim();
    if (!q) return;
    state.recent = [q, ...state.recent.filter(x => x !== q)].slice(0, 8);
    save();
    if ($('#recentWrap')) { $('#recentWrap').hidden = false; $('#recentChips').innerHTML = state.recent.map(x => `<button class="chip" data-q="${esc(x)}">${icon('clock')}${esc(x)}</button>`).join(''); }
  }
  function yearMatch(item, y) {
    if (!y) return true;
    const date = item.release_date || item.first_air_date || '';
    const yr = parseInt(date.slice(0, 4), 10);
    if (!yr) return false;
    if (y === 'classic') return yr < 1990;
    if (y.length === 4 && y.endsWith('0')) return yr >= parseInt(y, 10) && yr < parseInt(y, 10) + 10;
    return String(yr) === y;
  }
  function sortItems(list) {
    const arr = [...list];
    if (search.sort === 'rating') arr.sort((a, b) => Number(b.vote_average || 0) - Number(a.vote_average || 0));
    else if (search.sort === 'newest') arr.sort((a, b) => String(b.release_date || b.first_air_date || '').localeCompare(String(a.release_date || a.first_air_date || '')));
    else if (search.sort === 'popularity') arr.sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0));
    return arr;
  }
  function renderSearchLoading(label) {
    $('#resultMeta').textContent = label || t('loading');
    $('#resultsGrid').innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton" style="height:102px;border-radius:14px"></div>').join('');
    $('#loadMoreBtn').classList.add('hidden');
  }
  function freeMatches(q) {
    if (!q) return freeItems.slice();
    const nq = q.toLowerCase();
    return freeItems.filter(x => [x.names?.ar, x.names?.en, x.title, x.original_title].filter(Boolean).some(v => String(v).toLowerCase().includes(nq)));
  }
  async function loadSearchPage(reset = false) {
    if (search.busy) return;
    if (reset) { search.page = 0; search.items = []; }
    const page = search.page + 1;
    search.busy = true;
    const token = ++search.token;
    try {
      let items = [];
      let total = 0;
      const q = search.q.trim();

      if (q) {
        let data;
        if (search.type === 'movie') data = await tmdb('/search/movie', { query: q, page, include_adult: false, ...(search.year && /^\d{4}$/.test(search.year) ? { primary_release_year: search.year } : {}) });
        else if (search.type === 'tv') data = await tmdb('/search/tv', { query: q, page, include_adult: false, ...(search.year && /^\d{4}$/.test(search.year) ? { first_air_date_year: search.year } : {}) });
        else data = await tmdb('/search/multi', { query: q, page, include_adult: false });
        items = (data.results || []).filter(x => x.media_type !== 'person' && (x.poster_path || x.backdrop_path));
        total = data.total_results || items.length;
        if (search.type === 'all' || search.type === 'free') {
          const local = freeMatches(q).map(x => ({ ...x, media_type: 'movie', popularity: 0 }));
          const seen = new Set(items.map(x => String(x.id)));
          items = [...local.filter(x => !seen.has(String(x.id))), ...items];
        }
      } else if (search.browse) {
        const b = search.browse;
        if (b.kind === 'free') {
          items = freeItems.slice();
          total = items.length;
        } else if (b.kind === 'top') {
          const d = await tmdb('/movie/top_rated', { page });
          items = d.results || []; total = d.total_results || 0;
        } else if (b.kind === 'upcoming') {
          const d = await tmdb('/movie/upcoming', { page });
          items = d.results || []; total = d.total_results || 0;
        } else if (b.kind === 'arabic') {
          const [m, s] = await Promise.all([
            tmdb('/discover/movie', { with_original_language: 'ar', sort_by: sortParam(), page, 'vote_count.gte': 3 }),
            tmdb('/discover/tv', { with_original_language: 'ar', sort_by: sortParam(), page, 'vote_count.gte': 1 }),
          ]);
          items = [...(m.results || []), ...(s.results || [])];
          total = (m.total_results || 0) + (s.total_results || 0);
        } else if (b.kind === 'genre') {
          const d = await tmdb('/discover/movie', { with_genres: b.genre, sort_by: sortParam(), page, 'vote_count.gte': 30 });
          items = d.results || []; total = d.total_results || 0;
        } else if (b.kind === 'oscars') {
          const ids = b.ids && b.ids.length ? b.ids : OSCAR_IDS;
          const perPage = 18;
          const slice = ids.slice((page - 1) * perPage, page * perPage);
          const results = await Promise.all(slice.map(id => tmdb(`/movie/${id}`).catch(() => null)));
          items = results.filter(Boolean).map(x => ({ ...x, media_type: 'movie' }));
          total = ids.length;
        } else if (b.kind === 'hiddenGems') {
          const d = await tmdb('/discover/movie', {
            sort_by: 'vote_average.desc', page, include_adult: false,
            'vote_count.gte': 250, 'vote_count.lte': 14000, 'vote_average.gte': 7.7,
            'primary_release_date.gte': '1980-01-01',
          });
          items = d.results || []; total = d.total_results || 0;
        } else if (b.kind === 'world') {
          const d = await tmdb('/discover/movie', {
            with_origin_country: 'JP|FR|KR|ES|IT|IN|TR|DE', sort_by: sortParam(), page,
            include_adult: false, 'vote_count.gte': 40,
          });
          items = d.results || []; total = d.total_results || 0;
        } else if (b.kind === 'short') {
          const d = await tmdb('/discover/movie', {
            sort_by: sortParam(), page, include_adult: false,
            with_keywords: '263548', 'vote_count.gte': 10,
          });
          items = d.results || []; total = d.total_results || 0;
        } else if (b.kind === 'decade') {
          const start = Number(b.start) || 1990;
          const d = await tmdb('/discover/movie', {
            sort_by: sortParam(), page, include_adult: false, 'vote_count.gte': 120,
            'primary_release_date.gte': `${start}-01-01`,
            'primary_release_date.lte': `${start + 9}-12-31`,
          });
          items = d.results || []; total = d.total_results || 0;
        } else {
          const type = b.type === 'tv' ? 'tv' : 'movie';
          const params = { sort_by: sortParam(), page, include_adult: false };
          if (type === 'movie') params['vote_count.gte'] = 20;
          if (search.year) {
            if (search.year === 'classic') { params['vote_average.gte'] = 6; }
            else if (search.year.length === 4 && search.year.endsWith('0')) { params['primary_release_date.gte'] = search.year + '-01-01'; params['primary_release_date.lte'] = (parseInt(search.year, 10) + 9) + '-12-31'; }
            else if (/^\d{4}$/.test(search.year)) { params['primary_release_date.gte'] = search.year + '-01-01'; params['primary_release_date.lte'] = search.year + '-12-31'; }
          }
          const d = await tmdb(type === 'tv' ? '/discover/tv' : '/discover/movie', params);
          items = d.results || []; total = d.total_results || 0;
        }
      }

      if (search.year) items = items.filter(x => yearMatch(x, search.year));
      items = sortItems(items);
      if (token !== search.token) return;

      search.page = page;
      search.total = total;
      search.items = reset ? items : [...search.items, ...items];
      renderResults(search.items, total, reset);
    } catch (e) {
      if (token !== search.token) return;
      if (reset) $('#resultsGrid').innerHTML = `<div class="empty">${icon('wifi-off')}<b>${state.lang === 'ar' ? 'تعذر البحث الآن' : 'Search is unavailable'}</b></div>`;
      toast(state.lang === 'ar' ? 'تعذر جلب النتائج' : 'Could not fetch results', 'err');
    } finally {
      if (token === search.token) { search.busy = false; $('#loadMoreBtn').classList.remove('hidden'); }
    }
  }
  function sortParam() {
    if (search.sort === 'rating') return 'vote_average.desc';
    if (search.sort === 'newest') return 'primary_release_date.desc';
    if (search.sort === 'popularity') return 'popularity.desc';
    return 'popularity.desc';
  }
  function renderResults(items, total, reset) {
    const q = search.q.trim();
    const label = search.browse && !q ? search.browse.label : (q ? `«${q}»` : '');
    $('#resultMeta').innerHTML = `${label ? `<b>${esc(label)}</b> — ` : ''}<b>${num(items.length)}</b> ${t('results')}${total && total > items.length ? ` <span class="muted">/ ${num(total)}</span>` : ''}`;
    const grid = $('#resultsGrid');
    if (!items.length) {
      grid.innerHTML = `<div class="search-empty" style="grid-column:1/-1"><div class="big">${icon('search')}</div><b>${t('notFound')}</b><p style="margin-top:6px;font-size:11px">${t('tryOther')}</p></div>`;
      $('#loadMoreBtn').classList.add('hidden');
      return;
    }
    grid.innerHTML = items.map(resultHTML).join('');
    $('#loadMoreBtn').classList.toggle('hidden', !(search.browse || q) || items.length >= total || search.type === 'free');
    updateSaveButtons();
  }
  function resultHTML(item) {
    const it = register(item);
    const key = keyOf(it);
    return `<div class="result" data-result-key="${key}" role="button" tabindex="0">
      <img class="result-img" loading="lazy" src="${img(it.poster_path, 'w185')}" alt="" onerror="this.src='${PLACEHOLDER}'">
      <div class="result-body">
        <div class="result-title">${esc(titleOf(it))}</div>
        <div class="result-meta"><span class="num">${dateOf(it) || '—'}</span><i class="dot-sep"></i><span>${typeLabel(it)}</span>${Number(it.vote_average) > 0 ? `<span class="star">${icon('star')}${Number(it.vote_average).toFixed(1)}</span>` : ''}</div>
        <div class="result-overview">${esc(overviewOf(it) || '')}</div>
      </div>
      <div class="result-actions">
        <button class="ha-btn" data-act="result-save" data-save-key="${key}" aria-label="${t('add')}">${icon(isFavorite(it) ? 'heart-fill' : 'plus')}</button>
        <button class="ha-btn" data-act="result-open" aria-label="${t('details')}">${icon('info')}</button>
      </div>
    </div>`;
  }
  function openBrowse(kind, extra = {}) {
    const labels = {
      movie: state.lang === 'ar' ? 'كل الأفلام' : 'All movies',
      tv: state.lang === 'ar' ? 'كل المسلسلات' : 'All series',
      arabic: state.lang === 'ar' ? 'أفلام ومسلسلات عربية' : 'Arabic movies & series',
      top: state.lang === 'ar' ? 'الأعلى تقييماً' : 'Top rated',
      upcoming: state.lang === 'ar' ? 'قادم قريباً' : 'Coming soon',
      free: state.lang === 'ar' ? 'داخل المشغل' : 'In player',
      oscars: state.lang === 'ar' ? 'جوائز الأوسكار' : 'Oscar winners',
      hiddenGems: state.lang === 'ar' ? 'لآلئ سينمائية مخفية' : 'Hidden cinematic gems',
      world: state.lang === 'ar' ? 'سينما من كل العالم' : 'Cinema from around the world',
      short: state.lang === 'ar' ? 'أفلام قصيرة' : 'Short films',
      decade: state.lang === 'ar'
        ? `أفضل أفلام ${extra.start || 1990}${extra.start ? 's' : ''}`
        : `Best of the ${extra.start || 1990}s`,
      anime: state.lang === 'ar' ? 'أنمي' : 'Anime',
      explore: state.lang === 'ar' ? 'استكشف' : 'Explore',
    };
    openSearch({ kind, type: kind === 'tv' ? 'tv' : 'all', label: labels[kind] || '', ...extra });
  }
  function openGenre(id, label) {
    openSearch({ kind: 'genre', genre: id, type: 'all', label });
  }

  /* ---------------- detail ---------------- */
  function detailSkeleton() {
    return `<div class="detail-hero"><div class="d-bg" style="background:#0d0f16"></div><div class="detail-body-wrap">
      <div class="detail-poster skeleton"></div>
      <div class="detail-info" style="width:100%"><div class="skeleton" style="height:40px;max-width:420px"></div><div class="skeleton sk-line" style="max-width:300px"></div><div class="skeleton sk-line short"></div></div>
    </div></div><div class="detail-content"><div class="skeleton" style="height:160px;border-radius:16px"></div></div>`;
  }
  async function openDetail(key) {
    const base = getItem(key) || (() => {
      const m = /^(movie|tv)-(\d+)$/.exec(key || '');
      return m ? register({ id: Number(m[2]), media_type: m[1], title: '', name: '' }) : null;
    })();
    if (!base) return;
    detailKey = keyOf(base);
    if (seasonsOf(base).length) {
      detailData = base;
      renderFreeSeriesDetail(base);
      openOverlay('detailOverlay');
      sendActivity('فتح التفاصيل', titleOf(base));
      return;
    }
    detailData = null;
    $('#detailSheet').innerHTML = detailSkeleton();
    openOverlay('detailOverlay');
    const type = typeOf(base), id = base.tmdbId || base.id;
    const isTv = type === 'tv';
    try {
      const append = isTv
        ? 'credits,aggregate_credits,videos,similar,recommendations,content_ratings,external_ids'
        : 'credits,videos,similar,recommendations,release_dates,external_ids';
      const d = await tmdb(`/${type}/${id}`, { append_to_response: append });
      const item = register({ ...createStubFromData(d, type), ...base, ...d, media_type: type });
      item.names = base.names || item.names;
      item._free = base._free || isFree(item);
      item._servers = base._servers || item._servers;
      item._subs = base._subs || item._subs;
      detailData = item;
      renderDetail(item);
      sendActivity('فتح التفاصيل', titleOf(item));
    } catch (e) {
      const it = getItem(detailKey);
      if (it) renderDetail(it, true);
      else {
        $('#detailSheet').innerHTML = `<div class="detail-content"><div class="empty">${icon('wifi-off')}<b>${state.lang === 'ar' ? 'تعذر تحميل التفاصيل' : 'Could not load details'}</b></div></div>`;
        showOffline();
      }
    }
  }
  function createStubFromData(d, type) {
    return {
      id: d.id, media_type: type, poster_path: d.poster_path, backdrop_path: d.backdrop_path,
      title: d.title, name: d.name, original_title: d.original_title, original_name: d.original_name,
      release_date: d.release_date, first_air_date: d.first_air_date,
      vote_average: d.vote_average, vote_count: d.vote_count, overview: d.overview,
      original_language: d.original_language, genre_ids: (d.genres || []).map(g => g.id),
    };
  }
  function renderFreeSeriesDetail(d) {
    const title = titleOf(d);
    const seasons = seasonsOf(d);
    const first = seasons[0];
    const firstEp = first?.episodes?.[0] || {};
    const total = episodeCount(d);
    const servers = firstEp.servers || d._servers || [];
    const subs = firstEp.subtitles || d._subs || [];
    const year = dateOf(d);
    const rating = Number(d.vote_average || 0);
    const pct = Math.max(3, Math.min(100, Math.round(rating * 10)));
    const genresList = state.lang === 'ar' ? (d._genresAr || []) : (d._genresEn || []);
    $('#detailSheet').innerHTML = `
      <div class="detail-hero">
        <div class="d-bg" style="background-image:url('${img(d.backdrop_path || d.poster_path, 'original')}')"></div>
        <div class="detail-body-wrap">
          <div class="detail-poster"><img src="${img(d.poster_path, 'w500')}" alt="${esc(title)}" onerror="this.src='${PLACEHOLDER}'"></div>
          <div class="detail-info">
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px">
              <span class="pill" style="height:23px">${icon('tv')}${state.lang === 'ar' ? 'مسلسل كامل' : 'Full series'}</span>
            </div>
            <h2>${esc(title)}</h2>
            ${d._tagline ? `<div class="detail-tag">«${esc(d._tagline)}»</div>` : ''}
            <div class="detail-meta">
              <span class="num">${year || '—'}</span><i class="dot-sep"></i>
              <span>${t('series')}</span><i class="dot-sep"></i>
              <span>${countLabel(seasons.length, 'season', 'seasons')}</span><i class="dot-sep"></i>
              <span>${countLabel(total, 'ep', 'eps')}</span>
              ${rating > 0 ? `<span class="star" style="margin-inline-start:4px">${icon('star')}<b class="num">${rating.toFixed(1)}</b></span>` : ''}
            </div>
            <div class="detail-actions">
              <button class="btn btn-primary" data-dact="watch">${icon('play')}<span>${state.lang === 'ar' ? 'شاهد الحلقة الأولى' : 'Play episode 1'}</span></button>
              <button class="btn" data-dact="trailer">${icon('film')}<span class="hide-sm">${t('trailer')}</span></button>
              <button class="btn btn-icon" data-dact="save" data-save-key="${detailKey}" aria-label="${t('add')}">${icon(isFavorite(d) ? 'heart-fill' : 'plus')}</button>
              <button class="btn btn-icon" data-dact="share" aria-label="${t('share')}">${icon('share')}</button>
              <div class="detail-score" style="margin-inline-start:auto">
                <div class="score-ring" style="--p:${pct}"><b>${rating ? rating.toFixed(1) : '—'}</b></div>
                <div><small style="font-size:8.5px;color:var(--muted);display:block;letter-spacing:.1em">${state.lang === 'ar' ? 'تقييم الجمهور' : 'AUDIENCE'}</small><b style="font-size:9.5px;font-weight:500;color:var(--ink-soft)">${num(d.vote_count || 0)} ${t('votes')}</b></div>
              </div>
            </div>
            <div class="genre-tags">${genresList.slice(0, 6).map(g => `<span class="genre-tag">${esc(g)}</span>`).join('')}</div>
          </div>
        </div>
      </div>
      <div class="detail-tabs" id="detailTabs">
        <button class="dtab on" data-dtab="overview">${t('overview')}</button>
        <button class="dtab" data-dtab="episodes">${t('episodes')} <span class="count">${num(total)}</span></button>
        <button class="dtab" data-dtab="sources">${t('sources')}</button>
      </div>
      <div class="detail-content">
        <div class="dpanel" data-panel="overview">
          <div class="detail-grid">
            <div>
              <p class="prose clamped" id="detailOverview">${esc(overviewOf(d) || (state.lang === 'ar' ? 'لا يتوفر وصف لهذا العمل حالياً.' : 'No overview available yet.'))}</p>
              <button class="more-btn" data-dact="more" id="moreOverview">${t('more')} ↓</button>
              <div class="d-block" style="margin-top:22px">
                <div class="d-block-head"><h3>${state.lang === 'ar' ? 'لماذا مرناه؟' : 'Why Marnah?'}</h3><span class="pill green">${icon('shield')}${state.lang === 'ar' ? 'ملكية عامة' : 'Public domain'}</span></div>
                <div class="free-series-notes">
                  <div>${icon('server')}<span><b>${num(servers.length)} ${state.lang === 'ar' ? (servers.length === 1 ? 'سيرفر' : 'سيرفرات') : (servers.length === 1 ? 'server' : 'servers')}</b><small>${state.lang === 'ar' ? 'جودات متعددة لنفس الحلقة' : 'Multiple qualities per episode'}</small></span></div>
                  <div>${icon('cc')}<span><b>${subs.length ? (hasArabicSubs(subs) ? (state.lang === 'ar' ? 'ترجمة عربية متاحة' : 'Arabic subtitles') : (state.lang === 'ar' ? 'ترجمة متاحة' : 'Subtitles available')) : (state.lang === 'ar' ? 'بدون ترجمة مدمجة' : 'No embedded subtitles')}</b><small>${state.lang === 'ar' ? 'يمكنك رفع ملف VTT عربي من المشغل' : 'You can upload an Arabic VTT in the player'}</small></span></div>
                  <div>${icon('layers')}<span><b>${countLabel(seasons.length, 'season', 'seasons')}</b><small>${state.lang === 'ar' ? 'اختر الموسم والحلقة داخل المشغل' : 'Pick a season and episode in the player'}</small></span></div>
                </div>
              </div>
            </div>
            <aside>
              <div class="facts-card">
                ${fact(t('status'), state.lang === 'ar' ? 'متاح' : 'Available')}
                ${fact(t('language'), state.lang === 'ar' ? 'إنجليزي' : 'English')}
                ${fact(t('seasons'), num(seasons.length))}
                ${fact(t('episodes'), countLabel(total, 'ep', 'eps'))}
                ${fact(state.lang === 'ar' ? 'السيرفرات' : 'Servers', num(servers.length))}
                ${fact(state.lang === 'ar' ? 'الترخيص' : 'License', d.license || (state.lang === 'ar' ? 'ملكية عامة' : 'Public domain'))}
              </div>
            </aside>
          </div>
        </div>
        <div class="dpanel hidden" data-panel="episodes">
          <div class="episodes-head"><h3 style="font-size:14px">${t('episodes')}</h3>
            <select class="select" id="freeSeasonSelect" style="height:32px">${seasons.map(s => `<option value="${s.number}" ${Number(s.number) === Number(first?.number) ? 'selected' : ''}>${seasonLabel(s.number)}${seasonTitleExtra(s)}</option>`).join('')}</select>
          </div>
          <div class="ep-list" id="freeEpisodeList"></div>
        </div>
        <div class="dpanel hidden" data-panel="sources">
          <div class="detail-grid"><div>
            <div class="d-block">
              <div class="d-block-head"><h3>${state.lang === 'ar' ? 'سيرفرات داخل المشغل' : 'In-player servers'}</h3><span class="pill green">${icon('shield')}${state.lang === 'ar' ? 'مرخّص / ملكية عامة' : 'Licensed / public domain'}</span></div>
              ${servers.map((s, i) => `<button class="server" data-dact="watch" data-src-id="${esc(s.id)}" data-season="${first?.number}" data-episode="${firstEp.number}" style="margin-bottom:7px"><span class="server-idx">${num(i + 1)}</span><span><b>${esc(serverSlotLabel(i))}</b><small>${state.lang === 'ar' ? 'ملف مباشر' : 'Direct file'} · ${esc(d.license || '')}</small></span><span class="s-q">${state.lang === 'ar' ? 'مباشر' : 'Direct'}</span></button>`).join('')}
              <div class="watch-note">${state.lang === 'ar' ? 'كل حلقة تحتوي على سيرفراتها الخاصة. اختر الحلقة ثم بدّل السيرفر من داخل المشغل.' : 'Each episode has its own servers. Pick an episode, then switch servers inside the player.'}</div>
            </div>
            <button class="btn btn-sm" data-dact="add-source">${icon('plus')}${state.lang === 'ar' ? 'أضف سيرفراً / مصدراً مرخصاً' : 'Add a licensed server / source'}</button>
            <div class="source-note">${icon('info')}<span>${t('sourceNote')}</span></div>
          </div><aside><div class="facts-card"><div class="fact-row"><span>${state.lang === 'ar' ? 'السيرفرات' : 'Servers'}</span><b>${num(servers.length)}</b></div><div class="fact-row"><span>${state.lang === 'ar' ? 'الترخيص' : 'License'}</span><b>${esc(d.license || '')}</b></div></div></aside></div>
        </div>
      </div>`;
    updateSaveButtons();
    $('#detailSheet').scrollTop = 0;
    $('#detailOverlay').scrollTop = 0;
    renderFreeEpisodeList(d, first?.number);
    enhanceSelect($('#freeSeasonSelect'));
    $('#moreOverview')?.addEventListener('click', () => {
      const p = $('#detailOverview');
      const clamped = p.classList.toggle('clamped');
      $('#moreOverview').innerHTML = clamped ? `${t('more')} ↓` : (state.lang === 'ar' ? 'أقل ↑' : 'Less ↑');
    });
  }
  function renderFreeEpisodeList(d, seasonNo) {
    const box = $('#freeEpisodeList');
    if (!box) return;
    const season = seasonByNumber(d, seasonNo);
    const eps = (season?.episodes || []).filter(e => e.number);
    box.innerHTML = eps.length ? eps.map(e => {
      const subs = e.subtitles || [];
      const servers = e.servers || [];
      const thumb = e.still || d.backdrop_path || d.poster_path;
      return `<div class="ep" data-freedact="episode" data-season="${season.number}" data-episode="${e.number}" role="button" tabindex="0">
        <span class="ep-num num">${num(e.number)}</span>
        ${thumb ? `<img class="ep-img" loading="lazy" src="${esc(img(thumb, 'w300'))}" alt="">` : ''}
        <div class="ep-body"><b>${esc(epTitle(e))}</b><p>${esc(e.overview || '')}</p>
          <div class="ep-tags">${servers.length ? `<span>${icon('server')}${num(servers.length)} ${state.lang === 'ar' ? (servers.length === 1 ? 'سيرفر' : 'سيرفرات') : (servers.length === 1 ? 'server' : 'servers')}</span>` : ''}${subs.length ? `<span class="${hasArabicSubs(subs) ? 'ar' : ''}">${icon('cc')}${hasArabicSubs(subs) ? 'AR' : 'CC'}</span>` : ''}</div>
        </div>
        <span class="ep-meta">${e.runtime ? runtimeText(e.runtime) : ''}${icon('play')}</span>
      </div>`;
    }).join('') : `<div class="empty">${icon('tv')}<b>${t('empty')}</b></div>`;
  }
  function renderDetail(d, partial = false) {
    const type = typeOf(d);
    const free = isFree(d);
    const title = titleOf(d);
    const year = dateOf(d);
    const rating = Number(d.vote_average || 0);
    const pct = Math.max(3, Math.min(100, Math.round(rating * 10)));
    const runtime = type === 'tv' ? countLabel((d.number_of_seasons || (d.seasons || []).filter(s => s.season_number > 0).length || 0), 'season', 'seasons') : runtimeText(d.runtime || d._runtime);
    const tagline = d.tagline || d._tagline || '';
    const cert = certification(d, type);
    const genresList = (d.genres && d.genres.length) ? d.genres.map(g => g.name) : (state.lang === 'ar' ? (d._genresAr || []) : (d._genresEn || []));
    const cast = (d.credits?.cast || d.aggregate_credits?.cast || []).slice(0, 14);
    const directors = type === 'tv'
      ? (d.created_by || []).map(x => x.name)
      : (d.credits?.crew || []).filter(x => x.job === 'Director').map(x => x.name);
    const videos = d.videos?.results || [];
    const trailer = pickTrailer(videos);
    const similar = dedupe([...(d.similar?.results || []), ...(d.recommendations?.results || [])], type);
    const seasons = (d.seasons || []).filter(s => s.season_number > 0);
    const firstSeason = seasons.length ? seasons[0].season_number : 1;

    $('#detailSheet').innerHTML = `
      <div class="detail-hero">
        <div class="d-bg" style="background-image:url('${img(d.backdrop_path || d.poster_path, 'original')}')"></div>
        <div class="detail-body-wrap">
          <div class="detail-poster"><img src="${img(d.poster_path, 'w500')}" alt="${esc(title)}" onerror="this.src='${PLACEHOLDER}'"></div>
          <div class="detail-info">
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px">
              ${d.status ? `<span class="pill" style="height:23px">${esc(translateStatus(d.status))}</span>` : ''}
            </div>
            <h2>${esc(title)}</h2>
            ${tagline ? `<div class="detail-tag">«${esc(tagline)}»</div>` : ''}
            <div class="detail-meta">
              <span class="num">${year || '—'}</span><i class="dot-sep"></i>
              <span>${typeLabel(d)}</span><i class="dot-sep"></i>
              <span>${runtime}</span>
              ${cert ? `<i class="dot-sep"></i><span class="pill" style="height:21px;font-size:9.5px">${esc(cert)}</span>` : ''}
              ${rating > 0 ? `<span class="star" style="margin-inline-start:4px">${icon('star')}<b class="num">${rating.toFixed(1)}</b></span>` : ''}
            </div>
            <div class="detail-actions">
              <button class="btn btn-primary" data-dact="watch">${icon('play')}<span>${t('watch')}</span></button>
              <button class="btn" data-dact="trailer">${icon('film')}<span class="hide-sm">${t('trailer')}</span></button>
              <button class="btn btn-icon" data-dact="save" data-save-key="${detailKey}" data-save-label="" aria-label="${t('add')}">${icon(isFavorite(d) ? 'heart-fill' : 'plus')}</button>
              <button class="btn btn-icon" data-dact="share" aria-label="${t('share')}">${icon('share')}</button>
              <div class="detail-score" style="margin-inline-start:auto">
                <div class="score-ring" style="--p:${pct}"><b>${rating ? rating.toFixed(1) : '—'}</b></div>
                <div><small style="font-size:8.5px;color:var(--muted);display:block;letter-spacing:.1em">${state.lang === 'ar' ? 'تقييم الجمهور' : 'AUDIENCE'}</small><b style="font-size:9.5px;font-weight:500;color:var(--ink-soft)">${num(d.vote_count || 0)} ${t('votes')}</b></div>
              </div>
            </div>
            <div class="genre-tags">${genresList.slice(0, 5).map(g => `<button class="genre-tag" data-genre="${esc(g)}">${esc(g)}</button>`).join('')}</div>
          </div>
        </div>
      </div>
      <div class="detail-tabs" id="detailTabs">
        <button class="dtab on" data-dtab="overview">${t('overview')}</button>
        ${type === 'tv' ? `<button class="dtab" data-dtab="episodes">${t('episodes')}</button>` : ''}
        <button class="dtab" data-dtab="similar">${t('similar')}</button>
        <button class="dtab" data-dtab="sources">${t('sources')}</button>
      </div>
      <div class="detail-content">
        <div class="dpanel" data-panel="overview">
          <div class="detail-grid">
            <div>
              <p class="prose clamped" id="detailOverview">${esc(overviewOf(d) || (state.lang === 'ar' ? 'لا يتوفر وصف لهذا العمل حالياً.' : 'No overview available yet.'))}</p>
              <button class="more-btn" data-dact="more" id="moreOverview">${t('more')} ↓</button>
              ${cast.length ? `<div class="d-block"><div class="d-block-head"><h3>${t('cast')}</h3></div><div class="cast-row">${cast.map(c => `<div class="cast"><img class="cast-img" loading="lazy" src="${img(c.profile_path, 'w185')}" alt="" onerror="this.src='${PLACEHOLDER}'"><b>${esc(c.name || '')}</b><small>${esc(c.character || c.roles?.[0]?.character || '')}</small></div>`).join('')}</div></div>` : ''}
            </div>
            <aside>
              <div class="facts-card">
                ${fact(t('status'), translateStatus(d.status))}
                ${fact(t('language'), langName(d.original_language))}
                ${type === 'tv' ? fact(t('network'), (d.networks || []).map(n => n.name).join('، ') || '—') : fact(t('runtime'), runtimeText(d.runtime || d._runtime))}
                ${type === 'tv' ? fact(t('seasons'), `${countLabel(d.number_of_seasons || seasons.length, 'season', 'seasons')} · ${countLabel(d.number_of_episodes || 0, 'ep', 'eps')}`) : fact(t('release'), d.release_date || year || '—')}
                ${directors.length ? fact(type === 'tv' ? t('creator') : t('director'), directors.join('، ')) : ''}
                ${type === 'movie' && d.budget ? fact(t('budget'), money(d.budget)) : ''}
                ${type === 'movie' && d.revenue ? fact(t('revenue'), money(d.revenue)) : ''}
                ${d.production_companies?.length ? fact(t('companies'), d.production_companies.slice(0, 2).map(c => c.name).join('، ')) : ''}
                ${fact(t('certification'), cert || '—')}
              </div>
            </aside>
          </div>
        </div>
        ${type === 'tv' ? `<div class="dpanel hidden" data-panel="episodes">
          <div class="episodes-head"><h3 style="font-size:14px">${t('episodes')}</h3>
            <select class="select" id="seasonSelect" style="height:32px">${seasons.map(s => `<option value="${s.season_number}" ${s.season_number === firstSeason ? 'selected' : ''}>${seasonLabel(s.season_number)}${seasonTitleExtra({ title: s.name })}</option>`).join('') || `<option value="1">${seasonLabel(1)}</option>`}</select>
          </div>
          <div class="ep-list" id="episodeList"><div class="skeleton" style="height:80px"></div></div>
        </div>` : ''}
        <div class="dpanel hidden" data-panel="similar">
          <div class="d-block-head"><h3>${t('similar')}</h3></div>
          <div class="library-grid">${similar.map(x => cardHTML(x)).join('') || `<div class="empty">${icon('film')}<b>${t('empty')}</b></div>`}</div>
        </div>
        <div class="dpanel hidden" data-panel="sources">
          ${sourcesPanelHTML(d, free, trailer)}
        </div>
      </div>`;
    updateSaveButtons();
    $('#detailSheet').scrollTop = 0;
    $('#detailOverlay').scrollTop = 0;
    if (type === 'tv') { loadSeason(firstSeason); enhanceSelect($('#seasonSelect')); }
    $('#moreOverview')?.addEventListener('click', () => {
      const p = $('#detailOverview');
      const clamped = p.classList.toggle('clamped');
      $('#moreOverview').innerHTML = clamped ? `${t('more')} ↓` : (state.lang === 'ar' ? 'أقل ↑' : 'Less ↑');
    });
  }
  function fact(label, value) {
    if (!value) return '';
    return `<div class="fact-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
  }
  function translateStatus(s) {
    if (!s) return '—';
    const map = { Released: 'صدر', 'Post Production': 'ما بعد الإنتاج', 'In Production': 'قيد الإنتاج', Planned: 'مخطط', Rumored: 'مسرّب', Canceled: 'ملغى', Returning: 'مستمر', Ended: 'انتهى' };
    return state.lang === 'ar' ? (map[s] || s) : s;
  }
  function certification(d, type) {
    try {
      if (type === 'tv') {
        const r = (d.content_ratings?.results || []).find(x => x.iso_3166_1 === 'SA') || (d.content_ratings?.results || [])[0];
        return r?.rating || '';
      }
      const results = d.release_dates?.results || [];
      for (const code of ['SA', 'AE', 'EG', 'US', 'GB']) {
        const r = results.find(x => x.iso_3166_1 === code);
        const cert = r?.release_dates?.find(x => x.certification)?.certification;
        if (cert) return cert;
      }
    } catch {}
    return '';
  }
  // TMDB filters videos by the requested language. Arabic metadata often has
  // zero videos, so trailers are always fetched in English (plus any Arabic).
  const TRAILER_QUERY = { language: 'en-US', include_video_language: 'en,ar,null' };
  function pickTrailer(videos) {
    if (!Array.isArray(videos)) return '';
    const yt = videos.filter(v => v.site === 'YouTube' && v.key);
    const rank = v => (v.type === 'Trailer' ? 3 : v.type === 'Teaser' ? 2 : 1) + (v.official ? 2 : 0);
    return (yt.sort((a, b) => rank(b) - rank(a))[0] || {}).key || '';
  }
  function dedupe(list, type) {
    const seen = new Set();
    return list.filter(x => {
      if (!x || !x.id || x.media_type === 'person') return false;
      if (!x.poster_path) return false;
      const k = String(x.id);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 18).map(x => ({ ...x, media_type: x.media_type || type }));
  }
  function sourcesPanelHTML(d, free, trailer) {
    const servers = free ? (d._servers || []) : [];
    return `<div class="detail-grid"><div>
      ${free ? `<div class="d-block"><div class="d-block-head"><h3>${state.lang === 'ar' ? 'سيرفرات داخل المشغل' : 'In-player servers'}</h3><span class="pill green">${icon('shield')}${state.lang === 'ar' ? 'مرخّص / ملكية عامة' : 'Licensed / public domain'}</span></div>
        ${servers.map((s, i) => `<button class="server" data-dact="watch" data-src-id="${esc(s.id)}"><span class="server-idx">${num(i + 1)}</span><span class="server-copy"><b>${esc(serverSlotLabel(i))}</b><small>${state.lang === 'ar' ? 'ملف مباشر' : 'Direct file'} · ${esc(d.license || '')}</small></span><span class="s-q">${state.lang === 'ar' ? 'مباشر' : 'Direct'}</span></button>`).join('')}
        ${d._subs?.length ? `<div class="watch-note">${state.lang === 'ar' ? 'ترجمات متاحة' : 'Subtitles available'}: ${d._subs.map(s => esc(s.label)).join(' · ')}</div>` : ''}
      </div>` : `<div class="d-block"><div class="d-block-head"><h3>${state.lang === 'ar' ? 'سيرفرات المشاهدة' : 'Streaming servers'}</h3><span class="pill">${icon('play')}${state.lang === 'ar' ? 'مشغّلات مضمّنة' : 'Embedded players'}</span></div>
        ${providerServers(d).map((p, i) => `<button class="server" data-dact="watch" data-src-id="${esc(p.id)}"><span class="server-idx">${num(i + 1)}</span><span class="server-copy"><b>${esc(serverSlotLabel(i))}</b><small>${p.arabic ? (state.lang === 'ar' ? 'سيرفر عربي · يفتح داخل المشغّل' : 'Arabic server · opens in the player') : (state.lang === 'ar' ? 'سيرفر مشاهدة · يفتح داخل المشغّل' : 'Streaming server · opens in the player')}</small></span><span class="s-q">${state.lang === 'ar' ? 'مضمّن' : 'Embed'}</span></button>`).join('')}
        <div class="watch-note">${state.lang === 'ar' ? 'سيرفرات خارجية مضمّنة عبر مشغّلات طرف ثالث. اختر واحداً، وإذا لم يعمل جرّب غيره.' : 'Third-party embedded players. Pick one; if it fails, try another.'}</div>
      </div>`}
      <button class="btn btn-sm" data-dact="add-source">${icon('plus')}${state.lang === 'ar' ? 'أضف مصدراً تملك حق بثّه' : 'Add a source you are licensed to stream'}</button>
      <div class="source-note">${icon('info')}<span>${t('sourceNote')}</span></div>
    </div><aside><div class="facts-card">
      <div class="fact-row"><span>${state.lang === 'ar' ? 'سيرفرات المشغل' : 'In-player servers'}</span><b>${num(free ? servers.length : PROVIDERS.length + 1)}</b></div>
      ${free ? `<div class="fact-row"><span>${state.lang === 'ar' ? 'الترخيص' : 'License'}</span><b>${esc(d.license || '')}</b></div>` : ''}
    </div></aside></div>`;
  }
  async function loadSeason(n) {
    const list = $('#episodeList');
    if (!list || !detailData) return;
    const id = detailData.id;
    const key = `${id}-${n}`;
    list.innerHTML = '<div class="skeleton" style="height:80px;margin-bottom:8px"></div><div class="skeleton" style="height:80px"></div>';
    try {
      let data = seasonCache.get(key);
      if (!data) { data = await tmdb(`/tv/${id}/season/${n}`); seasonCache.set(key, data); }
      const eps = (data.episodes || []).filter(e => e.episode_number);
      list.innerHTML = eps.length ? eps.map(e => `<div class="ep" data-dact="episode" data-ep="${e.episode_number}" role="button" tabindex="0">
        <span class="ep-num num">${e.episode_number}</span>
        ${e.still_path ? `<img class="ep-img" loading="lazy" src="${img(e.still_path, 'w300')}" alt="">` : ''}
        <div class="ep-body"><b>${esc(e.name || epLabel(e.episode_number))}</b><p>${esc(e.overview || '')}</p></div>
        <span class="ep-meta">${e.runtime ? runtimeText(e.runtime) : ''}</span>
      </div>`).join('') : `<div class="empty">${icon('tv')}<b>${t('empty')}</b></div>`;
    } catch {
      list.innerHTML = `<div class="empty">${icon('wifi-off')}<b>${state.lang === 'ar' ? 'تعذر تحميل الحلقات' : 'Could not load episodes'}</b></div>`;
    }
  }

  /* ---------------- watch / player ---------------- */
  const watch = { item: null, data: null, key: '', servers: [], active: -1, trailerKey: '', hls: null, lastSave: 0, playingTrailer: false, season: null, episode: null, subs: [], localSubs: [], subActive: -1, embed: false, audioActive: 0, switchToken: 0, epView: 'list', epFilter: 'all' };
  const video = () => $('#video');

  function watchDisplayTitle() {
    let out = titleOf(watch.item);
    if (watch.season && watch.episode) out += ` · ${seasonLabel(watch.season.number)} · ${epLabel(watch.episode.number)}`;
    return out;
  }
  function nextEpisodeOf(item, season, episode) {
    const seasons = seasonsOf(item);
    if (!seasons.length) return null;
    const s = seasonByNumber(item, season?.number);
    const eps = s?.episodes || [];
    const i = eps.findIndex(e => Number(e.number) === Number(episode?.number));
    if (i >= 0 && i < eps.length - 1) return { season: s, episode: eps[i + 1] };
    const si = seasons.findIndex(x => Number(x.number) === Number(s?.number));
    if (si >= 0 && si < seasons.length - 1) {
      const ns = seasons[si + 1];
      return { season: ns, episode: ns.episodes?.[0] || { number: 1 } };
    }
    return null;
  }
  /* ---------------- streaming providers (TMDB-ID embeds) ----------------
     Third-party embed players opened inside the watch stage. The site hosts
     no files itself: every provider is an iframe to an external service.   */
  const PROVIDERS = [
    { id: 'vidlink', name: 'VidLink', quality: '1080p', movie: id => `https://vidlink.pro/movie/${id}`, tv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}` },
    { id: 'vidfast', name: 'VidFast', quality: '1080p', movie: id => `https://vidfast.vc/movie/${id}?autoPlay=true`, tv: (id, s, e) => `https://vidfast.vc/tv/${id}/${s}/${e}?autoPlay=true` },
    { id: 'vidcore', name: 'VidCore', quality: '1080p', movie: id => `https://vidcore.io/movie/${id}`, tv: (id, s, e) => `https://vidcore.io/tv/${id}/${s}/${e}` },
    { id: 'vidnest', name: 'VidNest', quality: '1080p', movie: id => `https://vidnest.fun/movie/${id}`, tv: (id, s, e) => `https://vidnest.fun/tv/${id}/${s}/${e}` },
    { id: 'viduki', name: 'Viduki', quality: '1080p', movie: id => `https://www.viduki.net/1/movie/${id}?id=${id}`, tv: (id, s, e) => `https://www.viduki.net/1/tv/${id}/${s}/${e}?id=${id}` },
    { id: 'vidsrcsu', name: 'VidSrc', quality: '1080p', movie: id => `https://vidsrc.su/embed/movie/${id}`, tv: (id, s, e) => `https://vidsrc.su/embed/tv/${id}/${s}/${e}` },
    { id: 'vixsrc', name: 'VixSrc', quality: 'Auto', movie: id => `https://vixsrc.to/movie/${id}`, tv: (id, s, e) => `https://vixsrc.to/tv/${id}/${s}/${e}` },
    { id: 'vidsrcto', name: 'VidSrc.to', quality: 'Auto', movie: id => `https://vidsrc.to/embed/movie/${id}`, tv: (id, s, e) => `https://vidsrc.to/embed/tv/${id}/${s}/${e}` },
  ];
  // Best-effort Arabic catalogue. It resolves a direct stream through the
  // site's own backend, so it is listed with the numbered servers as well.
  const ARABIC_PROVIDER = { id: 'arabic', name: 'عربي', quality: 'Auto', arabic: true };
  function providerIdOf(item) {
    const raw = String(item?.tmdbId || item?.id || '');
    return /^\d+$/.test(raw) ? raw : '';
  }
  function providerServers(item) {
    const id = providerIdOf(item);
    if (!id) return [];
    const tv = typeOf(item) === 'tv';
    const s = Number(watch.season?.number) || 1;
    const e = Number(watch.episode?.number) || 1;
    const embeds = PROVIDERS.map(p => {
      let url = '';
      try { url = tv ? p.tv(id, s, e) : p.movie(id); } catch {}
      if (!url) return null;
      return { id: 'provider-' + p.id, label: p.name, quality: p.quality, kind: 'embed', subs: [], url, provider: p.id, providerName: p.name };
    }).filter(Boolean);
    const arabic = { id: 'provider-arabic', label: ARABIC_PROVIDER.name, quality: 'Auto', kind: 'arabic', subs: [], provider: 'arabic', providerName: 'Arabic', arabic: true, url: '' };
    // Put the Arabic server first only for Arabic titles; elsewhere keep it last
    // so the automatic first play never depends on an Arabic-only catalogue.
    return String(item.original_language || '').toLowerCase() === 'ar' ? [arabic, ...embeds] : [...embeds, arabic];
  }

  function sourceKind(s) {
    const url = String(s?.url || '');
    if (s?.kind === 'hls') return 'hls';
    if (s?.kind === 'embed') return 'embed';
    if (/\.m3u8($|[?#])/i.test(url)) return 'hls';
    if (/youtube(?:-nocookie)?\.com\/embed|youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/|dailymotion\.com\/embed|archive\.org\/embed/i.test(url)) return 'embed';
    return 'mp4';
  }
  function normalizeEmbedUrl(url) {
    const yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/i.exec(String(url || ''));
    return yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1&playsinline=1` : url;
  }
  function buildServers(item) {
    const subs = watch.episode?.subtitles || item._subs || [];
    const direct = [];
    (watch.episode?.servers || item._servers || []).forEach((s, i) => {
      const kind = s.kind || (/\.m3u8($|[?#])/i.test(String(s.url || '')) ? 'hls' : 'mp4');
      direct.push({ ...s, label: state.lang === 'ar' ? serverLabelAr(s.label, i) : s.label, kind, subs });
    });
    const id = String(item.tmdbId || item.id);
    const custom = state.sources.filter(s => !s.tmdbId || s.tmdbId === id).map(s => {
      const kind = sourceKind(s);
      return { id: 'custom-' + s.at, label: s.label, quality: s.quality || 'Auto', url: kind === 'embed' ? normalizeEmbedUrl(s.url) : s.url, kind, subs: [], custom: true };
    });
    // Licensed files first, then the external streaming providers, then the user's own sources.
    return [...direct, ...providerServers(item), ...custom];
  }
  function renderWatchHeader() {
    const it = watch.item, season = watch.season, episode = watch.episode;
    const totalSeasons = Number(it.number_of_seasons) || seasonsOf(it).length;
    const totalEps = Number(it.number_of_episodes) || episodeCount(it);
    $('#watchTitle').innerHTML = `${esc(titleOf(it))}${episode ? `<span class="watch-episode-title">${seasonLabel(season.number)} · ${epLabel(episode.number)}${(episode.title || episode.titleEn) ? ' — ' + esc(epTitle(episode)) : ''}</span>` : ''}`;
    $('#watchSub').innerHTML = `<span>${typeLabel(it)}</span><i class="dot-sep"></i><span class="num">${dateOf(it) || ''}</span>${totalSeasons ? `<i class="dot-sep"></i><span>${countLabel(totalSeasons, 'season', 'seasons')} · ${countLabel(totalEps, 'ep', 'eps')}</span>` : ''}`;
  }
  function seedSeasons(item, preferred) {
    if (!item || typeOf(item) !== 'tv' || seasonsOf(item).length) return;
    const src = (detailData && keyOf(detailData) === keyOf(item) && Array.isArray(detailData.seasons))
      ? detailData.seasons
      : (Array.isArray(item.seasons) ? item.seasons : []);
    let seasons = src
      .filter(s => Number(s.season_number) > 0)
      .map(s => ({ number: Number(s.season_number), title: s.name || '', episodes: [], episodeCount: Number(s.episode_count) || 0 }));
    if (!seasons.length) seasons = [{ number: Number(preferred) || 1, title: '', episodes: [], episodeCount: 0 }];
    item._seasons = seasons;
    catalog.set(keyOf(item), item);
  }
  async function hydrateSeasons(item, seasonNumber) {
    if (!item || typeOf(item) !== 'tv') return;
    const id = item.tmdbId || item.id;
    let seasons = seasonsOf(item);
    if (!seasons.length) return;
    // A card/hero may open a series before its detail payload exists: fetch the
    // real season list once, reusing the placeholder objects we already hold.
    if (!seasons.some(s => s.title || (s.episodes || []).length)) {
      try {
        const show = await tmdb(`/tv/${id}`);
        const byNum = new Map(seasons.map(s => [Number(s.number), s]));
        const list = (show.seasons || []).filter(s => Number(s.season_number) > 0).map(s => {
          const cur = byNum.get(Number(s.season_number));
          if (cur) {
            if (!cur.title) cur.title = s.name || '';
            cur.episodeCount = Number(s.episode_count) || cur.episodeCount || 0;
            return cur;
          }
          return { number: Number(s.season_number), title: s.name || '', episodes: [], episodeCount: Number(s.episode_count) || 0 };
        });
        if (list.length) {
          item._seasons = list;
          if (!item.number_of_seasons) item.number_of_seasons = show.number_of_seasons || list.length;
          if (!item.number_of_episodes) item.number_of_episodes = show.number_of_episodes || 0;
          catalog.set(keyOf(item), item);
          seasons = list;
          if (watch.item && keyOf(watch.item) === keyOf(item)) {
            const keep = Number(watch.season?.number) || 1;
            watch.season = seasons.find(s => Number(s.number) === keep) || seasons[0] || null;
            renderWatchHeader();
            renderWatchEpisodes();
          }
        }
      } catch {}
    }
    const n = Number(seasonNumber) || Number(watch.season?.number) || Number(seasons[0].number) || 1;
    const target = seasons.find(s => Number(s.number) === n);
    if (!target || (target.episodes && target.episodes.length)) return;
    try {
      const data = await tmdb(`/tv/${id}/season/${n}`);
      target.episodes = (data.episodes || []).filter(e => e.episode_number).map(e => ({
        number: Number(e.episode_number), title: e.name || '', overview: e.overview || '', runtime: e.runtime || null, still_path: e.still_path || '', air_date: e.air_date || '',
      }));
      target.episodeCount = target.episodes.length;
      if (watch.item && keyOf(watch.item) === keyOf(item) && Number(watch.season?.number) === n) {
        renderWatchHeader();
        renderWatchEpisodes();
      }
    } catch {}
  }
  function watchEpisodeProgress(season, episode) {
    const key = keyOf(watch.item) + `:s${Number(season?.number) || 1}e${Number(episode?.number) || 1}`;
    const pos = state.positions?.[key];
    const dur = Number(pos?.d) || 0;
    const at = Number(pos?.t) || 0;
    const pct = dur > 0 ? Math.max(0, Math.min(100, Math.round((at / dur) * 100))) : 0;
    const completed = dur > 0 && at >= dur - 10;
    const started = !completed && dur > 0 && (at > 8 || pct > 1);
    return { key, pos, pct, completed, started };
  }
  function seasonProgressStats(season) {
    const eps = season?.episodes || [];
    let watched = 0, started = 0, partial = 0;
    for (const ep of eps) {
      const p = watchEpisodeProgress(season, ep);
      if (p.completed) watched++;
      else if (p.started) { started++; partial += p.pct / 100; }
    }
    const total = eps.length || Number(season?.episodeCount) || 0;
    return { watched, started, total, loaded: eps.length, pct: total ? Math.min(100, Math.round(((watched + partial) / total) * 100)) : 0 };
  }
  function renderWatchEpisodes() {
    const card = $('#watchEpisodeCard');
    if (!card) return;
    const seasons = seasonsOf(watch.item);
    const ar = state.lang === 'ar';
    card.hidden = !seasons.length;
    if (!seasons.length) return;
    const season = seasonByNumber(watch.item, watch.season?.number) || seasons[0];
    const eps = season.episodes || [];
    const stats = seasonProgressStats(season);
    const next = nextEpisodeOf(watch.item, season, watch.episode);
    const seriesThumb = watch.item?.backdrop_path || watch.item?.poster_path;
    const allEpisodes = seasons.reduce((n, s) => n + (s.episodes || []).length, 0);
    const knownEpisodes = Number(watch.item?.number_of_episodes) || allEpisodes;

    $('#watchEpisodesTitle').textContent = ar ? 'رحلة المسلسل' : 'Series journey';
    $('#watchEpisodesSub').textContent = ar
      ? `${countLabel(seasons.length, 'season', 'seasons')} · ${countLabel(knownEpisodes, 'ep', 'eps')} — تنقّل بين المواسم، وتابع كل حلقة من حيث توقفت.`
      : `${countLabel(seasons.length, 'season', 'seasons')} · ${countLabel(knownEpisodes, 'ep', 'eps')} — move through seasons and pick up every episode where you left off.`;

    $('#watchSeasonSelect').innerHTML = seasons.map(s => {
      return `<option value="${s.number}" ${Number(s.number) === Number(season.number) ? 'selected' : ''}>${seasonLabel(s.number)}${seasonTitleExtra(s)}</option>`;
    }).join('');

    $('#watchSeasonRail').innerHTML = seasons.map(s => {
      const active = Number(s.number) === Number(season.number);
      const st = seasonProgressStats(s);
      const firstStill = (s.episodes || []).find(e => e.still || e.still_path);
      const art = firstStill?.still || firstStill?.still_path || watch.item?.backdrop_path || watch.item?.poster_path;
      const artUrl = art ? img(art, 'w300') : '';
      const meta = st.total
        ? countLabel(st.total, 'ep', 'eps')
        : (ar ? 'يُحمّل عند الاختيار' : 'Loads on select');
      return `<button class="we-season-card${active ? ' on' : ''}" type="button" role="tab" aria-selected="${active}" data-season="${s.number}">
        <span class="we-season-art"${artUrl ? ` style="background-image:url('${esc(artUrl)}')"` : ''}></span>
        <span class="we-season-veil"></span>
        <span class="we-season-ghost">${String(s.number).padStart(2, '0')}</span>
        <span class="we-season-copy">
          <small>${t('season')}</small>
          <b>${num(s.number)}</b>
          <em>${meta}</em>
        </span>
        <span class="we-season-meter"><i style="width:${st.pct}%"></i></span>
        <span class="we-season-check">${st.watched ? icon('check') : ''}</span>
      </button>`;
    }).join('');

    $('#watchSeriesRing').style.setProperty('--p', stats.pct);
    $('#watchWatchedCount').textContent = num(stats.watched);
    $('#watchEpisodeTotal').textContent = stats.total
      ? (ar ? `من ${countLabel(stats.total, 'ep', 'eps')}` : `of ${countLabel(stats.total, 'ep', 'eps')}`)
      : '—';
    $('#watchNextLabel').textContent = ar ? 'الحلقة التالية' : 'Next episode';
    $('#watchNextEp').disabled = !next;
    $('#watchNextEp').dataset.season = next?.season?.number || '';
    $('#watchNextEp').dataset.episode = next?.episode?.number || '';

    if (!eps.length) {
      $('#watchEpisodeFeature').innerHTML = `<div class="we-feature-loading"><span class="we-load-orbit"></span><b>${t('loading')}</b><small>${ar ? 'نجلب حلقات هذا الموسم من أرشيف مرناه…' : 'Fetching this season from the Marnah archive…'}</small></div>`;
      $('#watchEpisodeList').innerHTML = Array.from({ length: 4 }, () => `<div class="we-skeleton-row"><span></span><div><i></i><i></i></div></div>`).join('');
      $('#watchSeasonSummary').textContent = '';
      $('#watchGuideTitle').textContent = ar ? 'دليل الحلقات' : 'Episode guide';
      $('#watchEpisodeFilter').innerHTML = '';
      $('#watchEpisodeView').innerHTML = '';
      return;
    }

    const currentEp = watch.episode && eps.find(e => Number(e.number) === Number(watch.episode.number)) || eps[0];
    const currentInfo = watchEpisodeProgress(season, currentEp);
    const featureThumb = currentEp.still || currentEp.still_path || seriesThumb;
    const featureLabel = currentInfo.completed
      ? (ar ? 'أعد المشاهدة' : 'Watch again')
      : currentInfo.started
        ? (ar ? 'واصل من حيث توقفت' : 'Resume where you left off')
        : (ar ? 'حلقتك المختارة' : 'Your selected episode');
    const featureCta = currentInfo.completed
      ? (ar ? 'أعد الحلقة' : 'Replay episode')
      : currentInfo.started
        ? (ar ? 'واصل الحلقة' : 'Resume episode')
        : (ar ? 'شاهد الآن' : 'Watch now');
    const featureOverview = String(currentEp.overview || '').trim()
      || (ar ? 'تفاصيل هذه الحلقة تصل مع أرشيف مرناه. اضغط للمشاهدة أو انتقل إلى الحلقة التالية.' : 'Episode details arrive with the Marnah archive. Play now or continue to the next episode.');

    $('#watchEpisodeFeature').innerHTML = `<article class="we-feature-card${currentInfo.completed ? ' is-done' : ''}"${featureThumb ? ` style="--still:url('${esc(img(featureThumb, 'w780'))}')"` : ''}>
      <span class="we-feature-art" aria-hidden="true"></span>
      <span class="we-feature-shade" aria-hidden="true"></span>
      <span class="we-feature-ghost num" aria-hidden="true">${String(currentEp.number).padStart(2, '0')}</span>
      <div class="we-feature-copy">
        <span class="we-feature-eyebrow"><i></i>${featureLabel}</span>
        <h4>${esc(epTitle(currentEp))}</h4>
        <p>${esc(featureOverview.slice(0, 300))}</p>
        <div class="we-feature-meta">
          <span>${icon('tv')}${seasonLabel(season.number)} · ${epLabel(currentEp.number)}</span>
          ${currentEp.runtime ? `<span>${icon('clock')}${runtimeText(currentEp.runtime)}</span>` : ''}
          ${currentInfo.pct ? `<span class="we-feature-pct">${currentInfo.pct}% ${ar ? 'مشاهدة' : 'watched'}</span>` : ''}
        </div>
        ${currentInfo.pct && !currentInfo.completed ? `<span class="we-feature-progress"><i style="width:${currentInfo.pct}%"></i></span>` : ''}
        <div class="we-feature-actions">
          <button class="btn btn-primary we-feature-play" type="button" data-wep="${currentEp.number}">${icon('play')}<span>${featureCta}</span></button>
          ${next ? `<button class="btn we-feature-next" type="button" data-wep="${next.episode.number}" data-watch-season="${next.season.number}">${ar ? 'التالي' : 'Next'}${icon('next')}</button>` : ''}
        </div>
      </div>
    </article>`;

    const filter = ['all', 'resume', 'unwatched', 'watched'].includes(watch.epFilter) ? watch.epFilter : 'all';
    const filterLabels = {
      all: ar ? 'كل الحلقات' : 'All episodes',
      resume: ar ? 'قيد المشاهدة' : 'In progress',
      unwatched: ar ? 'لم تُشاهد' : 'Unwatched',
      watched: ar ? 'مكتملة' : 'Watched',
    };
    $('#watchEpisodeFilter').innerHTML = Object.entries(filterLabels).map(([key, label]) =>
      `<button type="button" class="${filter === key ? 'on' : ''}" data-watch-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join('');
    $('#watchEpisodeView').innerHTML = `<button type="button" class="${watch.epView === 'grid' ? '' : 'on'}" data-watch-view="list" aria-label="${ar ? 'عرض قائمة' : 'List view'}" aria-pressed="${watch.epView !== 'grid'}">${icon('list')}</button>
      <button type="button" class="${watch.epView === 'grid' ? 'on' : ''}" data-watch-view="grid" aria-label="${ar ? 'عرض شبكة' : 'Grid view'}" aria-pressed="${watch.epView === 'grid'}">${icon('layers')}</button>`;
    $('#watchGuideTitle').textContent = ar ? 'دليل الحلقات' : 'Episode guide';
    $('#watchSeasonSummary').textContent = `${countLabel(eps.length, 'ep', 'eps')}${stats.watched ? ` · ${countLabel(stats.watched, 'ep', 'eps')} ${ar ? 'مكتملة' : 'watched'}` : ''}`;
    $('#watchEpisodeList').classList.toggle('we-grid', watch.epView === 'grid');

    const visible = eps.filter(ep => {
      const p = watchEpisodeProgress(season, ep);
      if (filter === 'resume') return p.started;
      if (filter === 'unwatched') return !p.completed && !p.started;
      if (filter === 'watched') return p.completed;
      return true;
    });
    $('#watchEpisodeList').innerHTML = visible.length ? visible.map(e => {
      const p = watchEpisodeProgress(season, e);
      const thumb = e.still || e.still_path || seriesThumb;
      const isCurrent = Number(e.number) === Number(watch.episode?.number);
      const status = p.completed ? (ar ? 'شوهدت' : 'Watched')
        : p.started ? (ar ? 'قيد المشاهدة' : 'In progress')
          : isCurrent ? (ar ? 'حلقتك الحالية' : 'Your episode')
            : (ar ? 'لم تُشاهد' : 'Unwatched');
      const statusKind = p.completed ? 'done' : p.started ? 'resume' : isCurrent ? 'current' : 'fresh';
      const meta = [e.runtime ? runtimeText(e.runtime) : '', e.air_date ? String(e.air_date).slice(0, 4) : ''].filter(Boolean).join(' · ');
      return `<button class="wep wep-rich${isCurrent ? ' on' : ''} is-${statusKind}" type="button" data-wep="${e.number}" aria-label="${esc(epTitle(e))}">
        <span class="wep-index"><small>S${String(season.number).padStart(2, '0')}</small><b>${String(e.number).padStart(2, '0')}</b></span>
        <span class="wep-thumb">
          ${thumb ? `<img loading="lazy" src="${esc(img(thumb, 'w300'))}" alt="">` : `<span class="wep-noart">${icon('film')}</span>`}
          <span class="wep-thumb-shade"></span>
          <span class="wep-thumb-play">${icon('play')}</span>
          ${p.pct && !p.completed ? `<span class="wep-thumb-bar"><i style="width:${p.pct}%"></i></span>` : ''}
        </span>
        <span class="wep-body">
          <span class="wep-line"><b>${esc(epTitle(e))}</b><span class="wep-chip ${statusKind}">${status}</span></span>
          <small>${esc((e.overview || '').slice(0, 220) || (ar ? 'لا يوجد وصف لهذه الحلقة بعد.' : 'No description for this episode yet.'))}</small>
          <span class="wep-meta">${meta ? `${icon('clock')}<em>${esc(meta)}</em>` : ''}<span>${seasonLabel(season.number)}</span></span>
        </span>
        <span class="wep-go">${icon(isCurrent ? 'play' : 'chev-d')}</span>
      </button>`;
    }).join('') : `<div class="we-empty">${icon('spark')}<b>${ar ? 'لا حلقات في هذا التصنيف' : 'No episodes in this filter'}</b><span>${ar ? 'جرّب تصنيفاً آخر أو عد إلى كل الحلقات.' : 'Try another filter or return to all episodes.'}</span></div>`;

    requestAnimationFrame(() => {
      const rail = $('#watchSeasonRail');
      const active = rail?.querySelector('.we-season-card.on');
      if (active) active.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      const prev = $('#watchSeasonPrev'), nxt = $('#watchSeasonNext');
      if (rail && prev && nxt) {
        const overflow = rail.scrollWidth > rail.clientWidth + 8;
        prev.disabled = !overflow || rail.scrollLeft >= -2;
        nxt.disabled = !overflow;
      }
    });
  }
  function audioTracksOf() {
    if (watch.hls && Array.isArray(watch.hls.audioTracks) && watch.hls.audioTracks.length) {
      return watch.hls.audioTracks.map((t, i) => ({ label: t.name || t.lang || `Audio ${i + 1}`, lang: t.lang || '', index: i, source: 'hls' }));
    }
    const v = video();
    if (v && v.audioTracks && v.audioTracks.length) {
      return Array.from(v.audioTracks).map((t, i) => ({ label: t.label || t.language || `Audio ${i + 1}`, lang: t.language || '', index: i, source: 'native' }));
    }
    return [{ label: state.lang === 'ar' ? 'الصوت الأصلي' : 'Original audio', lang: '', index: 0, source: 'default' }];
  }
  function renderLangMenu() {
    const audioBox = $('#audioList');
    const tracks = audioTracksOf();
    if (watch.audioActive >= tracks.length) watch.audioActive = 0;
    if (audioBox) {
      audioBox.innerHTML = tracks.map((tr, i) => `<button data-audio="${i}" class="${i === watch.audioActive ? 'on' : ''}">${icon('volume')}<span>${esc(tr.label)}</span>${tr.lang ? `<small class="lang-code">${esc(String(tr.lang).toUpperCase())}</small>` : ''}<span class="tick">${icon('check')}</span></button>`).join('');
    }
    const box = $('#subsList');
    if (box) {
      const subs = watch.subs || [];
      box.innerHTML = `<button data-sub="-1" class="${watch.subActive < 0 ? 'on' : ''}">${t('off')}<span class="tick">${icon('check')}</span></button>` +
        subs.map((s, i) => {
          const ar = String(s.lang || '').toLowerCase().startsWith('ar') || /عرب/i.test(s.label || '');
          return `<button data-sub="${i}" class="${i === watch.subActive ? 'on' : ''}">${icon('cc')}<span>${esc(s.label || s.lang || ('Track ' + (i + 1)))}</span>${ar ? '<small class="lang-code ar">AR</small>' : ''}<span class="tick">${icon('check')}</span></button>`;
        }).join('');
    }
    const active = watch.subActive >= 0 ? (watch.subs || [])[watch.subActive] : null;
    const arActive = active && (String(active.lang || '').toLowerCase().startsWith('ar') || /عرب/i.test(active.label || ''));
    const badge = $('#langBadge');
    if (badge) {
      badge.textContent = active ? (arActive ? 'AR' : 'CC') : 'OFF';
      badge.classList.toggle('on', Boolean(active));
    }
    const meta = $('#langMenuMeta');
    if (meta) meta.textContent = active ? `${state.lang === 'ar' ? 'مفعّلة' : 'On'} · ${active.label || active.lang || 'CC'}` : (state.lang === 'ar' ? 'الترجمة متوقفة' : 'Subtitles off');
    const note = $('#langNote');
    if (note) {
      note.textContent = watch.embed
        ? (state.lang === 'ar' ? 'هذا السيرفر تضمين خارجي — استخدم أدوات المصدر للتحكم في الصوت والترجمة.' : 'This is an external embed — use the source player for audio and subtitles.')
        : (watch.subs?.length ? (state.lang === 'ar' ? 'اختر مسار الترجمة أو ارفع ملف VTT عربي.' : 'Pick a subtitle track or upload a VTT file.') : (state.lang === 'ar' ? 'لا توجد ترجمة مدمجة لهذا السيرفر. يمكنك رفع ملف VTT عربي.' : 'No embedded subtitles for this source. Upload a VTT file.'));
    }
  }
  async function openWatch(item, opts = {}) {
    if (!item) return;
    const it = register(item);
    // Never reuse a cached detail payload for a different title.
    const sameAsDetail = detailData && keyOf(detailData) === keyOf(it);
    const data = (opts.data && keyOf(opts.data) === keyOf(it)) ? opts.data : (sameAsDetail ? detailData : null);
    seedSeasons(it, opts.season);
    const series = seasonsOf(it);
    const season = series.length ? seasonByNumber(it, opts.season ?? series[0].number) : null;
    const episode = season ? ((season.episodes || []).find(e => Number(e.number) === Number(opts.episode)) || season.episodes?.[0] || { number: Number(opts.episode) || 1 }) : null;
    if (!watch.item || keyOf(watch.item) !== keyOf(it)) watch.epFilter = 'all';
    watch.item = it;
    watch.data = data;
    watch.season = season;
    watch.episode = episode;
    watch.key = keyOf(it) + (episode ? `:s${season.number}e${episode.number}` : '');
    watch.active = -1;
    watch.playingTrailer = false;
    watch.embed = false;
    watch.audioActive = 0;
    watch.subs = episode?.subtitles || it._subs || [];
    watch.localSubs = [];
    watch.subActive = -1;

    renderWatchHeader();
    const backdrop = data?.backdrop_path || it.backdrop_path;
    $('#watchAmbient').style.backgroundImage = backdrop ? `url("${img(backdrop, 'w1280')}")` : 'none';
    $('#watchBelow').innerHTML = '';
    $('#addSourceForm').classList.add('hidden');
    closeMenus();
    hidePlayer();
    // Opening the player is a full-page transition. Close a detail sheet beneath
    // it so closing Watch never leaves a hidden, still-locked background.
    if ($('#detailOverlay')?.classList.contains('open')) closeOverlay('detailOverlay');
    openOverlay('watchOverlay');
    renderWatchEpisodes();
    renderLangMenu();

    const type = typeOf(it), id = it.tmdbId || it.id;
    let trailerKey = pickTrailer(data?.videos?.results || []);
    const local = Boolean(it._local);
    const jobs = [];
    if (!trailerKey && (!local || opts.mode === 'trailer')) jobs.push(tmdb(`/${type}/${id}/videos`, TRAILER_QUERY).then(d => { trailerKey = pickTrailer(d.results || []); }).catch(() => {}));
    if (jobs.length) await Promise.all(jobs);
    watch.trailerKey = trailerKey;
    watch.servers = buildServers(it);
    renderServers();
    renderLangMenu();
    updateWatchNote();
    hydrateSeasons(it, watch.season?.number || opts.season || 1);

    if (opts.openSource) {
      openAddSourceForm({ silent: true });
      showEmptyPlayer();
      saveActivityOnce('فتح نموذج إضافة مصدر');
      return;
    }

    const pickIndex = opts.pickServerId ? watch.servers.findIndex(s => String(s.id) === String(opts.pickServerId)) : -1;
    if (pickIndex >= 0) playServer(pickIndex);
    else if (opts.mode === 'trailer') {
      if (trailerKey) playTrailer(trailerKey);
      else { showEmptyPlayer(); toast(state.lang === 'ar' ? 'لا يوجد إعلان متاح لهذا العمل.' : 'No trailer available.', 'err'); }
    } else if (watch.servers.length) {
      playServer(0);
    } else {
      showEmptyPlayer();
    }

    saveActivityOnce(opts.mode === 'trailer' ? 'بدء الإعلان' : 'بدء المشاهدة');
  }
  function saveActivityOnce(action) {
    if (lastActivity === action + watch.key) return;
    lastActivity = action + watch.key;
    sendActivity(action, titleOf(watch.item));
  }
  function serverTypeLabel(s) {
    if (s.arabic) return state.lang === 'ar' ? 'سيرفر عربي' : 'Arabic server';
    if (s.provider) return state.lang === 'ar' ? 'سيرفر مشاهدة' : 'Streaming server';
    if (s.kind === 'embed') return state.lang === 'ar' ? 'تضمين خارجي' : 'External embed';
    if (s.kind === 'hls') return state.lang === 'ar' ? 'بث HLS' : 'HLS stream';
    if (s.custom) return state.lang === 'ar' ? 'مصدرك المرخص' : 'Your licensed source';
    return state.lang === 'ar' ? 'ملف مباشر' : 'Direct file';
  }
  function renderServers() {
    const box = $('#serverList');
    if (!box) return;
    const countEl = $('#serverCount');
    if (countEl) countEl.textContent = String(watch.servers.length);
    const meta = $('#serverMenuMeta');
    if (meta) meta.textContent = state.lang === 'ar' ? `${num(watch.servers.length)} سيرفر` : `${num(watch.servers.length)} servers`;
    if (!watch.servers.length) {
      box.innerHTML = `<div class="server-empty"><b>${t('noSource')}</b><span>${state.lang === 'ar' ? 'أضف مصدراً تملك حق بثّه من الزر بالأعلى.' : 'Add a source you are licensed to stream using the button above.'}</span></div>`;
      return;
    }
    box.innerHTML = watch.servers.map((s, i) => {
      const ar = hasArabicSubs(s.subs) || Boolean(s.arabic);
      const cc = hasAnySubs(s.subs);
      const metaText = [serverTypeLabel(s), cc ? (ar ? (state.lang === 'ar' ? 'ترجمة عربية' : 'Arabic subtitles') : (state.lang === 'ar' ? 'ترجمة' : 'Subtitles')) : ''].filter(Boolean).join(' · ');
      return `<button class="server ${i === watch.active ? 'on' : ''}" data-sid="${i}">
      <span class="server-idx">${num(i + 1)}</span>
      <span class="server-copy"><b>${esc(serverSlotLabel(i))}</b><small>${esc(metaText)}</small></span>
      <span class="s-q">${state.lang === 'ar' ? 'اختيار' : 'Source'}${ar ? ' <i class="s-ar">AR</i>' : ''}</span>
    </button>`;
    }).join('');
  }
  function openAddSourceForm(opts = {}) {
    closeMenus();
    $('#addSourceForm')?.classList.remove('hidden');
    $('#watchServerCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    wakeControls();
    if (!opts.silent) toast(state.lang === 'ar' ? 'أضف رابطاً تملك حق بثّه فقط' : 'Add a source you are licensed to stream', 'ok');
    setTimeout(() => $('#srcLabel')?.focus(), 140);
  }
  function updateWatchNote() {
    const direct = watch.servers.filter(s => s.kind !== 'embed' && !s.provider && s.kind !== 'arabic');
    const embeds = watch.servers.filter(s => s.kind === 'embed' && !s.provider);
    const providers = watch.servers.filter(s => s.provider && s.kind !== 'arabic');
    const arabic = watch.servers.filter(s => s.kind === 'arabic');
    if (!watch.servers.length) {
      $('#serverNote').textContent = state.lang === 'ar'
        ? 'لا يوجد بث مضمّن لهذا العمل. أضف رابط MP4 أو HLS أو Embed API تملك حق بثّه.'
        : 'No playback is bundled for this title. Add an MP4, HLS, or Embed API you are licensed to use.';
      return;
    }
    const parts = [];
    if (direct.length) parts.push(`${num(direct.length)} ${state.lang === 'ar' ? 'مباشر' : 'direct'}`);
    if (providers.length) parts.push(`${num(providers.length)} ${state.lang === 'ar' ? 'سيرفر مشاهدة' : 'streaming servers'}`);
    if (arabic.length) parts.push(`${num(arabic.length)} ${state.lang === 'ar' ? 'سيرفر عربي' : 'Arabic server'}`);
    if (embeds.length) parts.push(`${num(embeds.length)} ${state.lang === 'ar' ? 'تضمين' : 'embed'}`);
    $('#serverNote').textContent = state.lang === 'ar'
      ? `التبديل سلس ويحافظ على وقت المشاهدة عند الإمكان. ${parts.join(' · ')}. سيرفرات المشاهدة تعمل عبر مشغّلات خارجية مضمّنة.`
      : `Switching is smooth and keeps your place when possible. ${parts.join(' · ')}. Streaming servers run through embedded third-party players.`;
  }
  let spinnerTimer = null;
  function showSpinner(text) {
    const el = $('#playerSpinner');
    if (!el) return;
    const label = $('#playerSpinnerText');
    if (label) label.textContent = text || (state.lang === 'ar' ? 'جارٍ التشغيل…' : 'Loading…');
    el.classList.add('show');
    clearTimeout(spinnerTimer);
    spinnerTimer = setTimeout(hideSpinner, 12000);
  }
  function hideSpinner() {
    clearTimeout(spinnerTimer);
    $('#playerSpinner')?.classList.remove('show');
  }
  function showEmptyPlayer() {
    stopTrailer();
    stopEmbed();
    const stage = $('#playerStage');
    stage.classList.remove('trailer-mode', 'embed-mode', 'idle');
    hideSpinner();
    $('#playerPlaceholder').classList.remove('hidden');
    $('#bigPlay').classList.add('hidden');
    $('#ptBadge').textContent = '';
    video().classList.add('hidden');
    $('#watchBelow').innerHTML = '';
    if ($('#playerPlaceholder')) {
      $('#playerPlaceholder').querySelector('.pp-title').textContent = t('noSource');
      $('#playerPlaceholder').querySelector('.pp-text').textContent = state.lang === 'ar'
        ? 'لا يوجد بث متاح لهذا العمل الآن. جرّب سيرفراً آخر أو أضف مصدراً تملك حق بثّه.'
        : 'No playback is available for this title right now. Try another server or add a source you are licensed to stream.';
    }
  }
  function hidePlayer() {
    stopTrailer();
    stopEmbed();
    hideSpinner();
    const v = video();
    try { v.pause(); } catch {}
    v.removeAttribute('src');
    try { v.load(); } catch {}
    v.classList.add('hidden');
    Array.from(v.querySelectorAll('track')).forEach(t => t.remove());
    $('#playerPlaceholder').classList.remove('hidden');
    $('#bigPlay').classList.add('hidden');
    $('#playerStage').classList.remove('trailer-mode', 'embed-mode', 'switching');
    $('#ptBadge').textContent = '';
    $('#watchBelow').innerHTML = '';
    $('#timeCur').textContent = '0:00';
    $('#timeDur').textContent = '0:00';
    $('#seekPlayed').style.width = '0%';
    $('#seekBuffer').style.width = '0%';
    $('#seekKnob').style.left = '0%';
  }
  function stopPlayer() {
    persistVideo();
    stopTrailer();
    stopEmbed();
    hideSpinner();
    if (watch.hls) { try { watch.hls.destroy(); } catch {} watch.hls = null; }
    try { video().pause(); } catch {}
    closeMenus();
  }
  async function playServer(i) {
    const s = watch.servers[i];
    if (!s) return;
    const v = video();
    const prevKind = watch.servers[watch.active]?.kind;
    const prevDirect = prevKind === 'mp4' || prevKind === 'hls';
    const wasPlaying = Boolean(v && !v.paused);
    const resumeTime = prevDirect && v && Number.isFinite(v.currentTime) ? v.currentTime : 0;
    const switching = prevDirect && (s.kind === 'mp4' || s.kind === 'hls');
    const previous = watch.active;
    watch.active = i;
    renderServers();
    renderLangMenu();
    closeMenus();
    if (s.kind === 'arabic') {
      const ok = await playArabic(s);
      if (!ok) {
        // Arabic-only catalogue missed this title. On an Arabic title it is
        // first, so fall through to the next provider instead of dead-ending.
        if (i === 0 && watch.servers.length > 1) return playServer(1);
        watch.active = previous;
        renderServers();
        renderLangMenu();
      }
      return;
    }
    if (s.kind === 'embed') { playEmbed(s); return; }
    playUrl(s, {
      resumeTime: switching ? resumeTime : 0,
      autoplay: switching ? wasPlaying : true,
      switching,
    });
  }
  async function playArabic(s) {
    showSpinner(state.lang === 'ar' ? 'جارٍ تجهيز السيرفر العربي…' : 'Preparing the Arabic server…');
    try {
      const type = typeOf(watch.item) === 'tv' ? 'tv' : 'movie';
      const id = watch.item?.tmdbId || watch.item?.id;
      const params = new URLSearchParams({
        type,
        id: String(id || ''),
        s: String(watch.season?.number || 1),
        e: String(watch.episode?.number || 1),
      });
      const res = await fetch(`/api/arabic-stream?${params.toString()}`, { headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || 'no stream');
      hideSpinner();
      const proxied = `/api/arabic-proxy?url=${encodeURIComponent(data.url)}&ref=${encodeURIComponent(data.referer || '')}`;
      await playUrl({ ...s, kind: 'mp4', url: proxied, quality: data.quality || 'Auto' }, { autoplay: true });
      return true;
    } catch {
      hideSpinner();
      toast(state.lang === 'ar'
        ? 'السيرفر العربي ما لقى هذا العمل. جرّب سيرفراً آخر.'
        : 'The Arabic server could not find this title. Try another server.', 'err');
      return false;
    }
  }
  function playTrailer(key) {
    const stage = $('#playerStage');
    stopTrailer();
    stopEmbed();
    if (watch.hls) { try { watch.hls.destroy(); } catch {} watch.hls = null; }
    const v = video();
    try { v.pause(); } catch {}
    v.classList.add('hidden');
    $('#playerPlaceholder').classList.add('hidden');
    $('#bigPlay').classList.add('hidden');
    $('#watchBelow').innerHTML = '';
    stage.classList.add('trailer-mode');
    stage.classList.remove('embed-mode', 'idle');
    $('#ptTitle').textContent = watchDisplayTitle();
    $('#ptBadge').textContent = state.lang === 'ar' ? 'إعلان' : 'Trailer';
    showSpinner(state.lang === 'ar' ? 'جارٍ تشغيل الإعلان…' : 'Loading trailer…');
    const f = document.createElement('iframe');
    f.id = 'trailerFrame';
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&mute=1&rel=0&modestbranding=1&playsinline=1`;
    f.title = state.lang === 'ar' ? 'الإعلان' : 'Trailer';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.addEventListener('load', hideSpinner, { once: true });
    stage.appendChild(f);
    watch.playingTrailer = true;
    watch.embed = true;
    $('#watchBelow').innerHTML = `<button class="btn btn-sm" id="unmuteTrailer">${icon('volume')}${state.lang === 'ar' ? 'تشغيل الصوت' : 'Unmute'}</button><span class="muted" style="font-size:10px;align-self:center">${state.lang === 'ar' ? 'الإعلان يبدأ صامتاً — اضغط لتفعيل الصوت' : 'Trailer starts muted — tap to unmute'}</span>`;
    $('#unmuteTrailer')?.addEventListener('click', () => { f.src = f.src.replace('&mute=1', '&mute=0'); });
    renderLangMenu();
  }
  function stopTrailer() {
    const f = $('#trailerFrame');
    if (f) f.remove();
    if (watch.playingTrailer) watch.embed = false;
    watch.playingTrailer = false;
    $('#playerStage')?.classList.remove('trailer-mode');
  }
  function stopEmbed() {
    $('#embedFrame')?.remove();
    if (!watch.playingTrailer) {
      watch.embed = false;
      $('#playerStage')?.classList.remove('embed-mode');
    }
  }
  async function playEmbed(s) {
    stopTrailer();
    stopEmbed();
    if (watch.hls) { try { watch.hls.destroy(); } catch {} watch.hls = null; }
    const v = video();
    const stage = $('#playerStage');
    try { v.pause(); } catch {}
    v.classList.add('hidden');
    Array.from(v.querySelectorAll('track')).forEach(t => t.remove());
    stage.classList.remove('trailer-mode', 'idle', 'paused');
    stage.classList.add('embed-mode');
    $('#playerPlaceholder').classList.add('hidden');
    $('#bigPlay').classList.add('hidden');
    $('#ptTitle').textContent = watchDisplayTitle();
    const isProvider = Boolean(s.provider);
    $('#ptBadge').textContent = isProvider
      ? serverSlotLabel(watch.active)
      : (state.lang === 'ar' ? 'تضمين' : 'Embed');
    $('#watchBelow').innerHTML = isProvider
      ? `<div class="provider-hint">${icon('info')}<span>${state.lang === 'ar' ? 'السيرفر خارجي ومضمّن داخل المشغّل. إذا ظهر فارغاً أو توقف، جرّب سيرفراً آخر من القائمة أو افتحه مباشرة.' : 'This server is an external embed. If it stays blank or stops, try another server below or open it directly.'}</span><a class="btn btn-sm" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${state.lang === 'ar' ? 'فتح مباشرة' : 'Open directly'}</a></div>`
      : '';
    showSpinner(state.lang === 'ar' ? 'جارٍ فتح المصدر…' : 'Opening source…');
    const f = document.createElement('iframe');
    f.id = 'embedFrame';
    f.src = s.url;
    f.title = s.label || (state.lang === 'ar' ? 'مصدر خارجي' : 'External source');
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.setAttribute('allowfullscreen', '');
    f.loading = 'eager';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.addEventListener('load', hideSpinner, { once: true });
    stage.appendChild(f);
    watch.embed = true;
    watch.subs = [];
    watch.subActive = -1;
    renderLangMenu();
    saveActivityOnce('بدء المشاهدة');
  }
  async function ensureHls() {
    if (window.Hls) return window.Hls;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
      s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
    return window.Hls;
  }
  async function playUrl(s, opts = {}) {
    stopTrailer();
    stopEmbed();
    const v = video();
    const stage = $('#playerStage');
    const token = ++watch.switchToken;
    stage.classList.remove('trailer-mode', 'embed-mode', 'idle');
    stage.classList.add('paused');
    $('#playerPlaceholder').classList.add('hidden');
    $('#bigPlay').classList.add('hidden');
    $('#watchBelow').innerHTML = '';
    v.classList.remove('hidden');
    $('#ptTitle').textContent = watchDisplayTitle();
    $('#ptBadge').textContent = serverSlotLabel(watch.active);
    watch.embed = false;
    if (watch.hls) { try { watch.hls.destroy(); } catch {} watch.hls = null; }
    showSpinner(opts.switching ? (state.lang === 'ar' ? 'جارٍ التبديل…' : 'Switching…') : (state.lang === 'ar' ? 'جارٍ التشغيل…' : 'Loading…'));
    const url = s.url;
    const isHls = s.kind === 'hls' || /\.m3u8($|[?#])/i.test(url);
    const pos = state.positions[watch.key];
    const savedTime = pos && pos.d && pos.t > 8 && pos.t < pos.d - 15 ? pos.t : 0;
    const targetTime = Number(opts.resumeTime) > 0 ? Number(opts.resumeTime) : savedTime;
    let metadataHandled = false;
    const handleMetadata = () => {
      if (metadataHandled || token !== watch.switchToken) return;
      metadataHandled = true;
      $('#timeDur').textContent = clock(v.duration);
      $('#volume').value = v.volume;
      if (targetTime > 0.5 && Number.isFinite(v.duration)) {
        try { v.currentTime = Math.min(targetTime, Math.max(0, v.duration - 1)); } catch {}
        if (!opts.switching && savedTime) toast(`${t('resume')} ${clock(targetTime)}`, 'ok');
      }
      hideSpinner();
      if (opts.autoplay === false) {
        stage.classList.add('paused');
        $('#bigPlay').classList.remove('hidden');
      } else {
        v.play().catch(() => { $('#bigPlay').classList.remove('hidden'); hideSpinner(); });
      }
    };
    v.addEventListener('loadedmetadata', handleMetadata, { once: true });
    addSubtitles(s);
    if (isHls) {
      const native = v.canPlayType('application/vnd.apple.mpegurl');
      if (!native) {
        try {
          const Hls = await ensureHls();
          if (Hls && Hls.isSupported()) {
            watch.hls = new Hls({ maxBufferLength: 40 });
            watch.hls.loadSource(url);
            watch.hls.attachMedia(v);
            watch.hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (token !== watch.switchToken) return;
              renderLangMenu();
              hideSpinner();
              if (opts.autoplay !== false) v.play().catch(() => {});
            });
            watch.hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => renderLangMenu());
          } else { v.src = url; }
        } catch { v.src = url; }
      } else v.src = url;
    } else v.src = url;
    saveActivityOnce('بدء المشاهدة');
  }
  function addSubtitles(s) {
    const v = video();
    Array.from(v.querySelectorAll('track')).forEach(t => t.remove());
    const subs = [...(s.subs || []), ...(watch.localSubs || [])];
    subs.forEach((sub, i) => {
      const tr = document.createElement('track');
      tr.kind = 'subtitles';
      tr.label = sub.label || sub.lang || ('Track ' + (i + 1));
      tr.srclang = sub.lang || 'ar';
      tr.src = sub.url;
      if (sub.default) tr.default = true;
      v.appendChild(tr);
    });
    watch.subs = subs;
    watch.subActive = -1;
    renderLangMenu();
    if (subs.some(x => x.default)) {
      watch.subActive = subs.findIndex(x => x.default);
      renderLangMenu();
      setTimeout(() => { try { const tr = v.textTracks[watch.subActive]; if (tr) tr.mode = 'showing'; } catch {} }, 300);
    }
  }
  function clock(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  function persistVideo() {
    const v = video();
    if (!watch.key || !v || !v.duration || !Number.isFinite(v.duration) || v.currentTime < 5) return;
    state.positions[watch.key] = { t: v.currentTime, d: v.duration, at: Date.now() };
    const pct = Math.round((v.currentTime / v.duration) * 100);
    if (pct >= 2) setHistory(watch.item, pct, watchProgressMeta());
    save();
  }
  let idleTimer = null;
  function wakeControls() {
    const stage = $('#playerStage');
    if (!stage) return;
    stage.classList.remove('idle');
    clearTimeout(idleTimer);
    if (anyPlayerMenuOpen() || watch.embed) return;
    if (!video().paused && !stage.classList.contains('trailer-mode')) {
      idleTimer = setTimeout(() => {
        if (anyPlayerMenuOpen() || watch.embed) return;
        stage.classList.add('idle');
      }, 2800);
    }
  }
  function bindPlayer() {
    const v = video();
    if (!v) return;
    v.addEventListener('play', () => {
      $('#playerStage').classList.remove('paused', 'idle');
      $('#bigPlay').classList.add('hidden');
      $('#btnPlay').innerHTML = icon('pause');
      hideSpinner();
      wakeControls();
      if (watch.key) saveActivityOnce('استئناف المشاهدة');
    });
    v.addEventListener('playing', hideSpinner);
    v.addEventListener('pause', () => {
      $('#playerStage').classList.add('paused');
      $('#btnPlay').innerHTML = icon('play');
      clearTimeout(idleTimer);
      persistVideo();
    });
    v.addEventListener('loadedmetadata', () => {
      $('#timeDur').textContent = clock(v.duration);
      $('#volume').value = v.volume;
    });
    v.addEventListener('timeupdate', () => {
      if (!v.duration) return;
      const p = (v.currentTime / v.duration) * 100;
      $('#seekPlayed').style.width = p + '%';
      $('#seekKnob').style.left = p + '%';
      $('#timeCur').textContent = clock(v.currentTime);
      if (Date.now() - watch.lastSave > 5000) { watch.lastSave = Date.now(); persistVideo(); }
    });
    v.addEventListener('progress', () => {
      try {
        if (v.buffered.length) $('#seekBuffer').style.width = ((v.buffered.end(v.buffered.length - 1) / v.duration) * 100) + '%';
      } catch {}
    });
    v.addEventListener('waiting', () => { $('#playerStage').classList.add('paused'); });
    v.addEventListener('canplay', () => { hideSpinner(); if (!v.paused) $('#playerStage').classList.remove('paused'); });
    v.addEventListener('ended', () => {
      const pct = 99;
      setHistory(watch.item, pct, { ...watchProgressMeta(), position: v.duration || 0, remaining: 0 });
      state.positions[watch.key] = { t: v.duration || 0, d: v.duration || 0, at: Date.now() };
      save();
      if ($('#watchEpisodeCard') && !$('#watchEpisodeCard').hidden) renderWatchEpisodes();
      toast(state.lang === 'ar' ? 'انتهى العرض — مشاهدة ممتعة!' : 'Finished — enjoy!', 'ok');
      $('#bigPlay').classList.remove('hidden');
      $('#playerStage').classList.add('paused');
    });
    v.addEventListener('error', () => {
      hideSpinner();
      if (v.classList.contains('hidden') || !v.getAttribute('src')) return;
      toast(state.lang === 'ar' ? 'تعذر تشغيل هذا المصدر. جرّب سيرفراً آخر.' : 'This source could not play. Try another server.', 'err');
      showEmptyPlayer();
    });

    $('#btnPlay').addEventListener('click', () => { if (v.paused) v.play().catch(() => {}); else v.pause(); });
    $('#bigPlay').addEventListener('click', () => { if (v.getAttribute('src')) v.play().catch(() => {}); else if (watch.servers.length) playServer(Math.max(0, watch.active)); });
    $('#btnBack').addEventListener('click', () => { v.currentTime = Math.max(0, v.currentTime - 10); wakeControls(); });
    $('#btnFwd').addEventListener('click', () => { v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); wakeControls(); });
    $('#btnMute').addEventListener('click', () => { v.muted = !v.muted; $('#btnMute').innerHTML = icon(v.muted ? 'mute' : 'volume'); });
    $('#volume').addEventListener('input', e => { v.volume = Number(e.target.value); v.muted = v.volume === 0; $('#btnMute').innerHTML = icon(v.muted ? 'mute' : 'volume'); });
    $('#btnFull').addEventListener('click', () => {
      const st = $('#playerStage');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else st.requestFullscreen?.().catch(() => toast(state.lang === 'ar' ? 'ملء الشاشة غير متاح' : 'Fullscreen is not available'));
    });
    $('#btnPip').addEventListener('click', async () => {
      try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await v.requestPictureInPicture(); }
      catch { toast(state.lang === 'ar' ? 'صورة داخل صورة غير متاحة' : 'PiP is not available', 'err'); }
    });
    $('#btnLang').addEventListener('click', e => {
      e.stopPropagation();
      wakeControls();
      renderLangMenu();
      $('#settingsMenu').classList.remove('open');
      $('#langMenu').classList.toggle('open');
    });
    $('#btnSettings').addEventListener('click', e => {
      e.stopPropagation();
      wakeControls();
      $('#langMenu').classList.remove('open');
      $('#settingsMenu').classList.toggle('open');
    });

    // seek drag
    const seek = $('#seek');
    const seekTo = e => {
      const r = seek.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      if (v.duration) { v.currentTime = p * v.duration; updateSeekUI(p * 100); }
    };
    let dragging = false;
    seek.addEventListener('pointerdown', e => { dragging = true; seek.setPointerCapture?.(e.pointerId); seekTo(e); });
    seek.addEventListener('pointermove', e => { if (dragging) seekTo(e); });
    seek.addEventListener('pointerup', () => { dragging = false; });
    seek.addEventListener('pointercancel', () => { dragging = false; });
    function updateSeekUI(p) { $('#seekPlayed').style.width = p + '%'; $('#seekKnob').style.left = p + '%'; }

    // menus
    $('#speedList').innerHTML = [0.75, 1, 1.25, 1.5, 2].map(s => `<button data-speed="${s}" class="${s === 1 ? 'on' : ''}">${s === 1 ? (state.lang === 'ar' ? 'عادي' : 'Normal') : s + '×'}<span class="tick">${icon('check')}</span></button>`).join('');
    $('#settingsMenu').addEventListener('click', e => {
      const b = e.target.closest('[data-speed]');
      if (b) {
        v.playbackRate = Number(b.dataset.speed);
        $$('#speedList [data-speed]').forEach(x => x.classList.toggle('on', x === b));
      }
    });
    $('#langMenu').addEventListener('click', e => {
      e.stopPropagation();
      const audio = e.target.closest('[data-audio]');
      if (audio) {
        const idx = Number(audio.dataset.audio);
        const tracks = audioTracksOf();
        const track = tracks[idx];
        if (track?.source === 'hls' && watch.hls) {
          try { watch.hls.audioTrack = track.index; } catch {}
        } else if (track?.source === 'native' && v.audioTracks) {
          Array.from(v.audioTracks).forEach((t, i) => { t.enabled = i === idx; });
        }
        watch.audioActive = idx;
        renderLangMenu();
        return;
      }
      const b = e.target.closest('[data-sub]');
      if (!b) return;
      const idx = Number(b.dataset.sub);
      watch.subActive = idx;
      Array.from(v.textTracks || []).forEach((tr, i) => { tr.mode = i === idx ? 'showing' : 'disabled'; });
      renderLangMenu();
      if (idx >= 0) toast(state.lang === 'ar' ? 'تم تفعيل الترجمة' : 'Subtitles on', 'ok');
    });
    $('#subsFile').addEventListener('change', e => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        const url = URL.createObjectURL(new Blob([rd.result], { type: 'text/vtt' }));
        const tr = document.createElement('track');
        tr.kind = 'subtitles'; tr.label = f.name.replace(/\.vtt$/i, ''); tr.srclang = 'ar'; tr.src = url; tr.default = true;
        Array.from(v.querySelectorAll('track')).forEach(t => { t.mode = 'disabled'; });
        v.appendChild(tr);
        setTimeout(() => { try { v.textTracks[v.textTracks.length - 1].mode = 'showing'; } catch {} }, 200);
        const local = { label: tr.label, lang: 'ar', url, local: true };
        watch.localSubs = [...(watch.localSubs || []), local];
        watch.subs = [...(watch.subs || []), local];
        watch.subActive = watch.subs.length - 1;
        renderLangMenu();
        toast(state.lang === 'ar' ? 'أُضيفت الترجمة المحلية' : 'Local subtitles added', 'ok');
        e.target.value = '';
      };
      rd.readAsText(f);
    });

    // server switching
    $('#serverList').addEventListener('click', e => {
      const b = e.target.closest('[data-sid]');
      if (b) playServer(Number(b.dataset.sid));
    });
    $('#watchSeasonSelect').addEventListener('change', e => {
      const season = seasonByNumber(watch.item, e.target.value);
      if (!season) return;
      openWatch(watch.item, { season: season.number, episode: season.episodes?.[0]?.number, data: watch.data });
    });
    function scrollSeasonRail(dir) {
      const rail = $('#watchSeasonRail');
      if (!rail) return;
      const rtl = document.documentElement.dir === 'rtl';
      rail.scrollBy({ left: dir * (rtl ? -1 : 1) * Math.max(250, rail.clientWidth * 0.72), behavior: 'smooth' });
    }
    function refreshSeasonArrows() {
      const rail = $('#watchSeasonRail'), prev = $('#watchSeasonPrev'), nxt = $('#watchSeasonNext');
      if (!rail || !prev || !nxt) return;
      const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
      const rtl = document.documentElement.dir === 'rtl';
      const pos = rtl ? Math.abs(Math.min(0, rail.scrollLeft)) : rail.scrollLeft;
      prev.disabled = pos <= 3;
      nxt.disabled = pos >= max - 3;
    }
    $('#watchSeasonPrev')?.addEventListener('click', () => scrollSeasonRail(-1));
    $('#watchSeasonNext')?.addEventListener('click', () => scrollSeasonRail(1));
    $('#watchSeasonRail')?.addEventListener('scroll', refreshSeasonArrows, { passive: true });
    window.addEventListener('resize', () => { if ($('#watchOverlay')?.classList.contains('open')) refreshSeasonArrows(); }, { passive: true });
    $('#watchEpisodeCard').addEventListener('click', e => {
      const seasonBtn = e.target.closest('[data-season]');
      if (seasonBtn) {
        const season = seasonByNumber(watch.item, seasonBtn.dataset.season);
        if (!season) return;
        openWatch(watch.item, { season: season.number, episode: season.episodes?.[0]?.number, data: watch.data });
        return;
      }
      const filterBtn = e.target.closest('[data-watch-filter]');
      if (filterBtn) {
        watch.epFilter = filterBtn.dataset.watchFilter;
        renderWatchEpisodes();
        return;
      }
      const viewBtn = e.target.closest('[data-watch-view]');
      if (viewBtn) {
        watch.epView = viewBtn.dataset.watchView === 'grid' ? 'grid' : 'list';
        renderWatchEpisodes();
        return;
      }
      const epBtn = e.target.closest('[data-wep]');
      if (epBtn) {
        const season = Number(epBtn.dataset.watchSeason) || watch.season?.number;
        openWatch(watch.item, { season, episode: Number(epBtn.dataset.wep), data: watch.data });
      }
    });
    $('#watchNextEp').addEventListener('click', () => {
      const season = Number($('#watchNextEp').dataset.season);
      const ep = Number($('#watchNextEp').dataset.episode);
      if (season && ep) openWatch(watch.item, { season, episode: ep, data: watch.data });
    });
    // add source
    $('#serverAddBtn')?.addEventListener('click', () => {
      const form = $('#addSourceForm');
      if (!form) return;
      const opening = form.classList.contains('hidden');
      form.classList.toggle('hidden');
      if (opening) {
        form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        setTimeout(() => $('#srcLabel')?.focus(), 120);
      }
    });
    $('#srcSave').addEventListener('click', () => {
      const label = $('#srcLabel').value.trim() || (state.lang === 'ar' ? 'مصدري' : 'My source');
      const url = $('#srcUrl').value.trim();
      if (!/^https?:\/\//i.test(url)) { toast(state.lang === 'ar' ? 'أدخل رابطاً صحيحاً يبدأ بـ http أو https' : 'Enter a valid http(s) URL', 'err'); return; }
      const at = Date.now();
      const kind = $('#srcKind')?.value || 'mp4';
      state.sources.push({ label, url, quality: 'Auto', kind, tmdbId: String(watch.item.tmdbId || watch.item.id), type: typeOf(watch.item), at });
      save();
      watch.servers = buildServers(watch.item);
      renderServers();
      updateWatchNote();
      $('#addSourceForm').classList.add('hidden');
      $('#srcLabel').value = '';
      $('#srcUrl').value = '';
      if ($('#srcKind')) $('#srcKind').value = 'mp4';
      const idx = watch.servers.findIndex(s => String(s.id) === 'custom-' + at);
      if (idx >= 0) playServer(idx);
      else toast(state.lang === 'ar' ? 'أُضيف المصدر — اختره من قائمة السيرفرات' : 'Source added', 'ok');
    });

    // auto-hide
    $('#playerStage').addEventListener('mousemove', wakeControls);
    $('#playerStage').addEventListener('touchstart', wakeControls, { passive: true });
    $('#playerStage').addEventListener('mouseleave', () => {
      if (!v.paused && !watch.embed && !anyPlayerMenuOpen()) $('#playerStage').classList.add('idle');
    });
  }

  /* ---------------- login / profile ---------------- */
  const QUOTES = [
    ['«السينما هي الحياة، بحلقاتها المحذوفة.»', '— مارتن سكورسيزي'],
    ['«كل ما أحتاجه لصناعة فيلم هو بندقية وفتاة.»', '— جان-لوك غودار'],
    ['«الفيلم حلم لا أنساه أبداً.»', '— أكيرا كوروساوا'],
    ['«الصورة تستحق أكثر من ألف كلمة… إلا إذا كانت عربية.»', '— مرناه'],
  ];
  let quoteTimer = null, quoteIndex = 0;
  async function fillLoginArt() {
    try {
      const d = await getTrending();
      const list = (d.results || []).filter(x => x.poster_path).slice(0, 9);
      $('#loginCollage').innerHTML = list.map(x => `<img src="${img(x.poster_path, 'w342')}" alt="" loading="lazy">`).join('');
    } catch {
      $('#loginCollage').innerHTML = freeItems.slice(0, 9).map(x => `<img src="${img(x.poster_path, 'w342')}" alt="">`).join('');
    }
    clearInterval(quoteTimer);
    quoteTimer = setInterval(() => {
      if (!$('#loginOverlay')?.classList.contains('open')) return;
      quoteIndex = (quoteIndex + 1) % QUOTES.length;
      $('#loginQuote').textContent = QUOTES[quoteIndex][0];
      $('#loginQuoteBy').textContent = QUOTES[quoteIndex][1];
      $$('#loginDots i').forEach((dot, i) => dot.classList.toggle('on', i === quoteIndex % 3));
    }, 6500);
  }
  function showLoginStep(n) {
    ['loginStep1', 'loginStep2', 'loginStep3', 'loginStep4'].forEach((id, i) => $('#' + id).classList.toggle('on', i === n - 1));
    $('#stepBar1').classList.toggle('on', n <= 2);
    $('#stepBar2').classList.toggle('on', n >= 2);
  }
  function setAuthTab(tab) {
    authTab = tab === 'telegram' ? 'telegram' : 'local';
    $$('#authTabs [data-auth-tab]').forEach(b => b.classList.toggle('on', b.dataset.authTab === authTab));
    $('#localAuthPanel').hidden = authTab !== 'local';
    $('#telegramAuthPanel').hidden = authTab !== 'telegram';
    if (authTab === 'telegram' && !botReady) {
      $('#localCard').hidden = false;
      $('#localCardTitle').textContent = serverUp ? (state.lang === 'ar' ? 'بوت تيليجرام غير مُعدّ' : 'Telegram bot not configured') : (state.lang === 'ar' ? 'الخادم غير متصل' : 'Server offline');
      $('#localCardText').textContent = state.lang === 'ar'
        ? (serverUp ? 'الخادم يعمل، لكن دخول تيليجرام يحتاج TELEGRAM_BOT_TOKEN في ملف .env. استخدم حساب مرناه من التبويب الأول.' : 'دخول تيليجرام يحتاج تشغيل الخادم. استخدم حساب مرناه من التبويب الأول أو تابع كزائر.')
        : 'Use the Marnah account tab, or continue as a guest.';
    }
    setTimeout(() => (authTab === 'local' ? $('#authLogin') : $('#telegramId'))?.focus(), 120);
  }
  function setAuthMode(mode) {
    authMode = mode === 'register' ? 'register' : 'login';
    const reg = authMode === 'register';
    $('#authModeTitle').textContent = reg ? (state.lang === 'ar' ? 'إنشاء حساب جديد' : 'Create an account') : (state.lang === 'ar' ? 'تسجيل الدخول' : 'Sign in');
    $('#authModeSub').textContent = reg
      ? (state.lang === 'ar' ? 'اسم مستخدم، اسم معروض، وبريد واحد — وتبدأ المشاهدة.' : 'Username, display name, and one email — then start watching.')
      : (state.lang === 'ar' ? 'مرحباً بعودتك — أدخل بياناتك للمتابعة.' : 'Welcome back — enter your details.');
    $('#authModeSwitch').textContent = reg ? (state.lang === 'ar' ? 'لدي حساب' : 'I have an account') : (state.lang === 'ar' ? 'إنشاء حساب' : 'Create one');
    $('#localAuthBtn').textContent = reg ? (state.lang === 'ar' ? 'إنشاء الحساب' : 'Create account') : (state.lang === 'ar' ? 'تسجيل الدخول' : 'Sign in');
    $('#authNameField').hidden = !reg;
    $('#authEmailField').hidden = !reg;
    if (!reg && $('#authEmail')) $('#authEmail').value = '';
    $('#authPassword').autocomplete = reg ? 'new-password' : 'current-password';
    $('#loginErrorA').innerHTML = '';
    $('#loginInfoA').innerHTML = '';
  }
  function localAuthError(msg, ok = false) {
    const el = $('#loginErrorA'), okEl = $('#loginInfoA');
    if (ok) { el.textContent = ''; okEl.innerHTML = `${icon('check')}<span>${esc(msg)}</span>`; }
    else { okEl.textContent = ''; el.innerHTML = `${icon('alert')}<span>${esc(msg)}</span>`; }
  }
  async function submitLocalAuth() {
    if (!serverUp) {
      localAuthError(state.lang === 'ar' ? 'حساب مرناه يحتاج تشغيل الخادم. يمكنك المتابعة كزائر الآن.' : 'Marnah accounts need the local server. Continue as a guest for now.');
      return;
    }
    const login = ($('#authLogin').value || '').trim();
    const password = $('#authPassword').value || '';
    const name = ($('#authName').value || '').trim();
    const email = ($('#authEmail').value || '').trim();
    if (login.length < 3) { localAuthError(state.lang === 'ar' ? 'اسم المستخدم 3 أحرف على الأقل.' : 'Username must be at least 3 characters.'); $('#authLogin').focus(); return; }
    if (password.length < 6) { localAuthError(state.lang === 'ar' ? 'كلمة المرور 6 أحرف على الأقل.' : 'Password must be at least 6 characters.'); $('#authPassword').focus(); return; }
    if (authMode === 'register') {
      if (name.length < 2) { localAuthError(state.lang === 'ar' ? 'الاسم المعروض حرفان على الأقل.' : 'Display name must be at least 2 characters.'); $('#authName').focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { localAuthError(state.lang === 'ar' ? 'أدخل بريداً إلكترونياً صحيحاً لرسالة الترحيب.' : 'Enter a valid email for your welcome message.'); $('#authEmail').focus(); return; }
    }
    const btn = $('#localAuthBtn');
    const label = btn.textContent;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${state.lang === 'ar' ? 'لحظة…' : 'One moment…'}`;
    try {
      const endpoint = authMode === 'register' ? '/api/register' : '/api/auth';
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password, name: authMode === 'register' ? (name || login) : undefined, email: authMode === 'register' ? email : undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || (state.lang === 'ar' ? 'تعذر إتمام العملية.' : 'Could not complete the request.'));
      session = d.user || { login, name: name || login, via: 'local' };
      unread = Number(d.user?.unread || 0);
      state.prefs.consent = Boolean($('#consentBox')?.checked);
      save();
      populateAccount();
      loadMessages();
      hydrateUserdata();
      showLoginStep(3);
      $('#successText').textContent = authMode === 'register'
        ? (state.lang === 'ar' ? 'أهلاً بك في مرناه. حسابك جاهز، ونسخة رسالة الترحيب بانتظارك في «رسائلي» — حتى لو تعذّر وصول البريد.' : 'Welcome to Marnah. Your account is ready, and a copy of your welcome message is in your inbox — even if email delivery is unavailable.')
        : unread > 0
          ? (state.lang === 'ar' ? 'تم تسجيل الدخول، ووصلتك رسالة جديدة من مرناه. تجدها في «رسائلي».' : 'Signed in. A new message from Marnah is waiting in your inbox.')
          : (state.lang === 'ar' ? 'تم تسجيل الدخول بنجاح. قائمتك وتقدمك أصبحا جاهزين.' : 'Signed in. Your list and progress are ready.');
      toast(state.lang === 'ar' ? (authMode === 'register' ? 'أهلاً بك في مرناه' : 'مرحباً بعودتك') : 'Welcome to Marnah', 'ok');
      sendActivity('تسجيل الدخول', 'مرناه');
      $('#authPassword').value = '';
    } catch (e) {
      localAuthError(e.message || (state.lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Could not reach the server'));
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
  function localGuest(name) {
    const display = String(name || '').trim() || (state.lang === 'ar' ? 'عضو مرناه' : 'Marnah member');
    localStorage.setItem('marnah:local', display);
    session = { local: true, name: display };
    populateAccount();
    showLoginStep(3);
    $('#successText').textContent = state.lang === 'ar' ? 'أنت الآن في وضع الزائر المحلي — قائمتك محفوظة على هذا المتصفح فقط.' : 'Local guest mode — your list is saved on this browser only.';
    toast(state.lang === 'ar' ? 'أهلاً بك في مرناه' : 'Welcome to Marnah', 'ok');
    sendActivity('تسجيل الدخول', 'زائر محلي');
  }
  function openLogin() {
    openOverlay('loginOverlay');
    $('#loginError1').textContent = '';
    $('#loginInfo1').textContent = '';
    $('#loginError2').textContent = '';
    $('#loginInfo2').textContent = '';
    $('#loginErrorA').innerHTML = '';
    $('#loginInfoA').innerHTML = '';
    $('#openBotBtn').style.display = botUrl ? '' : 'none';
    $('#botUsernameHint').textContent = botUrl ? '@' + botUrl.split('/').pop() : '@MarnahBot';
    if (botUrl) $('#openBotBtn').href = botUrl;
    if ($('#tgStatusPill')) $('#tgStatusPill').textContent = botReady ? (state.lang === 'ar' ? 'متاح' : 'Available') : (state.lang === 'ar' ? 'غير مُعدّ' : 'Not configured');
    $('#sendCodeBtn').disabled = !botReady;
    if (session) {
      showLoginStep(4);
      populateAccount();
      loadMessages();
    } else {
      showLoginStep(1);
      setAuthTab('local');
      setAuthMode('login');
      setTimeout(() => $('#authLogin')?.focus(), 160);
    }
  }
  function populateAccount() {
    const name = session?.name || (session?.via === 'telegram' ? (state.lang === 'ar' ? 'عضو مرناه' : 'Marnah member') : (state.lang === 'ar' ? 'عضو مرناه' : 'Marnah member'));
    const initial = String(name || 'M').trim().slice(0, 1).toUpperCase() || 'M';
    const subline = session?.local
      ? (state.lang === 'ar' ? 'حساب زائر على هذا المتصفح' : 'Guest account on this browser')
      : session?.via === 'telegram'
        ? 'Telegram ID · ' + session.telegramId
        : '@' + (session?.login || 'marnah');
    $('#accountAva').textContent = initial;
    $('#successAva').textContent = initial;
    $('#accountName').textContent = name;
    $('#accountId').textContent = subline;
    $('#successName').textContent = name;
    $('#successId').textContent = subline;
    $('#consentToggle').classList.toggle('on', Boolean(state.prefs.consent));
    const ava = $('#profileBtn');
    ava.textContent = initial;
    ava.classList.add('signed');
    ava.title = name;
    $('#profileAva').textContent = initial;
    $('#profileName').textContent = name;
    $('#profileSub').textContent = session?.local ? (state.lang === 'ar' ? 'حساب زائر — بياناتك على هذا المتصفح' : 'Guest account on this browser') : (state.lang === 'ar' ? 'حساب مرناه — قائمتك وتقدمك محفوظان' : 'Marnah account — your list and progress are saved');
    $('#profileLoginBtn').hidden = Boolean(session);
    $('#logoutBtn').hidden = !session;
    $('#profileConsentRow').hidden = !session;
    $('#prefConsent').classList.toggle('on', Boolean(state.prefs.consent));
    $('#profileLocalNote').hidden = !session?.local;
    updateMailBadge();
  }
  function updateMailBadge() {
    const canMail = Boolean(session && !session.local);
    unread = Math.max(0, Number(unread) || 0);
    const shown = unread > 99 ? '99+' : String(unread);
    ['#mailBtn', '#mailCount2', '#profileMailCount'].forEach(sel => {
      const el = $(sel);
      if (el) el.hidden = !canMail;
    });
    ['#mailCount2', '#profileMailCount'].forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.hidden = !canMail || unread === 0;
      el.textContent = shown;
    });
    const dot = $('#mailDot');
    if (dot) dot.hidden = !canMail || unread === 0;
    $('#mailBtn')?.classList.toggle('has-unread', canMail && unread > 0);
  }
  function mailDate(ts) {
    try {
      return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-SA' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts || Date.now()));
    } catch { return ''; }
  }
  function renderMessages() {
    const box = $('#messagesList');
    if (!box) return;
    if (!session || session.local) {
      box.innerHTML = `<div class="messages-empty">${icon('mail')}<b>${state.lang === 'ar' ? 'الرسائل للحسابات المسجلة' : 'Messages are for registered accounts'}</b><p>${state.lang === 'ar' ? 'أنشئ حساب مرناه لتصلك رسائل الترحيب والتحديثات داخل الموقع.' : 'Create a Marnah account to receive welcome messages and updates.'}</p></div>`;
      return;
    }
    if (!inbox.length) {
      box.innerHTML = `<div class="messages-empty">${icon('mail')}<b>${state.lang === 'ar' ? 'لا توجد رسائل بعد' : 'No messages yet'}</b><p>${state.lang === 'ar' ? 'ستظهر هنا رسالة الترحيب وأي تحديثات ترسلها إدارة مرناه.' : 'Welcome messages and Marnah updates will appear here.'}</p></div>`;
      return;
    }
    box.innerHTML = inbox.map(m => `<article class="message-card ${m.read ? '' : 'unread'}">
      <span class="message-ico">${icon('mail')}</span>
      <div class="message-main">
        <div class="message-top"><b>${esc(m.subject || (state.lang === 'ar' ? 'رسالة من مرناه' : 'Message from Marnah'))}</b><time>${esc(mailDate(m.createdAt))}</time></div>
        <p>${esc(m.body || '').replace(/\n/g, '<br>')}</p>
        ${m.read ? '' : `<span class="message-new">${state.lang === 'ar' ? 'جديدة' : 'New'}</span>`}
      </div>
    </article>`).join('');
  }
  async function loadMessages(showErrors = false) {
    if (!isHttp || !session || session.local || inboxBusy) { updateMailBadge(); return; }
    inboxBusy = true;
    try {
      const r = await fetch('/api/messages', { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      const previousUnread = unread;
      inbox = Array.isArray(d.messages) ? d.messages : [];
      unread = Number(d.unread || inbox.filter(m => !m.read).length || 0);
      updateMailBadge();
      if ($('#messagesOverlay')?.classList.contains('open')) renderMessages();
      else if (unread > previousUnread) toast(state.lang === 'ar' ? 'وصلتك رسالة جديدة في مرناه' : 'A new Marnah message arrived', 'ok');
    } catch (e) {
      if (showErrors) toast(state.lang === 'ar' ? 'تعذر تحميل الرسائل' : 'Could not load messages', 'err');
    } finally { inboxBusy = false; }
  }
  async function openMessages() {
    if (!session) { openLogin(); return; }
    if (session.local) {
      toast(state.lang === 'ar' ? 'أنشئ حساب مرناه لعرض الرسائل' : 'Create a Marnah account to view messages');
      openLogin();
      return;
    }
    openOverlay('messagesOverlay');
    renderMessages();
    await loadMessages(true);
    renderMessages();
    if (unread > 0) markAllMessagesRead(true);
  }
  async function markAllMessagesRead(silent = false) {
    if (!isHttp || !session || session.local) return;
    try {
      const r = await fetch('/api/messages/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) });
      if (r.ok) {
        inbox = inbox.map(m => ({ ...m, read: true }));
        unread = 0;
        updateMailBadge();
        renderMessages();
        if (!silent) toast(state.lang === 'ar' ? 'تم تحديد كل الرسائل كمقروءة' : 'All messages marked as read', 'ok');
      }
    } catch {}
  }
  function updateLoggedOut() {
    session = null;
    inbox = [];
    unread = 0;
    updateMailBadge();
    $('#profileBtn').textContent = '؟';
    $('#profileBtn').classList.remove('signed');
    $('#profileBtn').title = t('login');
    $('#profileAva').textContent = '؟';
    $('#profileName').textContent = state.lang === 'ar' ? 'زائر مرناه' : 'Marnah guest';
    $('#profileSub').textContent = state.lang === 'ar' ? 'سجّل الدخول لحفظ قائمتك ومزامنة تقدمك' : 'Sign in to save your list and sync progress';
    $('#profileLoginBtn').hidden = false;
    $('#logoutBtn').hidden = true;
    $('#profileConsentRow').hidden = true;
    $('#profileLocalNote').hidden = true;
  }
  async function detectSession() {
    if (!isHttp) {
      const local = localStorage.getItem('marnah:local');
      if (local) { session = { local: true, name: local }; populateAccount(); }
      else updateLoggedOut();
      return;
    }
    try {
      const h = await fetch('/api/health', { headers: { Accept: 'application/json' } }).then(r => r.json());
      botReady = Boolean(h.telegramReady);
      botUrl = h.botUrl || '';
      if (botUrl) { $('#openBotBtn').href = botUrl; $('#botEntry') && ($('#botEntry').href = botUrl); }
      const s = await fetch('/api/session', { headers: { Accept: 'application/json' } }).then(r => r.json());
      if (s.loggedIn) { session = s.user || { telegramId: s.telegramId, via: 'telegram' }; unread = Number(s.unread || s.user?.unread || 0); populateAccount(); loadMessages(); hydrateUserdata(); }
      else {
        const local = localStorage.getItem('marnah:local');
        if (local) { session = { local: true, name: local }; populateAccount(); }
        else updateLoggedOut();
      }
    } catch {
      serverUp = false;
      $('#offlineBar').classList.add('show');
      const local = localStorage.getItem('marnah:local');
      if (local) { session = { local: true, name: local }; populateAccount(); }
      else updateLoggedOut();
    }
  }
  function maskId(id) {
    const s = String(id);
    if (s.length <= 4) return s;
    return s.slice(0, 2) + '•'.repeat(Math.max(2, s.length - 4)) + s.slice(-2);
  }
  function loginError(step, msg, ok = false) {
    const el = $('#loginError' + step), okEl = $('#loginInfo' + step);
    if (ok) { el.textContent = ''; if (okEl) okEl.innerHTML = `${icon('check')}<span>${esc(msg)}</span>`; }
    else { if (okEl) okEl.textContent = ''; el.innerHTML = `${icon('alert')}<span>${esc(msg)}</span>`; }
  }
  async function requestCode(opts = {}) {
    const id = ($('#telegramId').value || '').trim();
    if (!/^\d{5,20}$/.test(id)) { loginError(1, state.lang === 'ar' ? 'أدخل Telegram ID بالأرقام فقط. أرسل /start إلى البوت ليعرضه لك.' : 'Enter a numeric Telegram ID.'); $('#telegramId').focus(); return; }
    if (!serverUp) { loginError(1, state.lang === 'ar' ? 'دخول تيليجرام يحتاج تشغيل الخادم. استخدم الدخول المحلي بالأسفل.' : 'Telegram sign-in needs the local server.'); $('#localCard').hidden = false; return; }
    const btn = $('#sendCodeBtn');
    btn.disabled = true;
    const label = btn.textContent;
    btn.innerHTML = `<span class="spinner"></span>${state.lang === 'ar' ? 'جارٍ الإرسال…' : 'Sending…'}`;
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telegramId: id }) });
      const d = await r.json();
      if (!r.ok) throw Object.assign(new Error(d.error || 'فشل الإرسال'), { startUrl: d.startUrl });
      localStorage.setItem('marnah:lastId', id);
      $('#maskedId').textContent = maskId(id);
      if (!opts.resend) showLoginStep(2);
      loginError(2, state.lang === 'ar' ? 'أرسلنا الرمز إلى محادثة البوت.' : 'Code sent to the bot chat.', true);
      clearOtp(); setTimeout(() => $$('#otpWrap .otp-input')[0]?.focus(), 120);
      startResend(60);
      if (!botUrl && d.startUrl) { botUrl = d.startUrl; $('#openBotBtn').href = d.startUrl; }
    } catch (e) {
      loginError(opts.resend ? 2 : 1, e.message || (state.lang === 'ar' ? 'تعذر الاتصال بالخادم' : 'Could not reach the server'));
      if (e.startUrl) { $('#openBotBtn').href = e.startUrl; $('#openBotBtn').style.display = ''; }
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
  let resendInt = null;
  function startResend(seconds) {
    clearInterval(resendInt);
    if (seconds <= 0) {
      $('#resendWrap').hidden = true;
      $('#resendBtn').classList.remove('hidden');
      return;
    }
    $('#resendWrap').hidden = false;
    $('#resendBtn').classList.add('hidden');
    $('#resendTimer').textContent = seconds;
    resendInt = setInterval(() => {
      seconds--;
      $('#resendTimer').textContent = Math.max(0, seconds);
      if (seconds <= 0) { clearInterval(resendInt); $('#resendWrap').hidden = true; $('#resendBtn').classList.remove('hidden'); }
    }, 1000);
  }
  function clearOtp() { $$('#otpWrap .otp-input').forEach(i => { i.value = ''; i.classList.remove('fill'); }); }
  function otpValue() { return $$('#otpWrap .otp-input').map(i => i.value).join(''); }
  let verifying = false;
  async function verifyCode() {
    if (verifying) return;
    const code = otpValue();
    if (!/^\d{6}$/.test(code)) { loginError(2, state.lang === 'ar' ? 'أدخل الأرقام الستة كاملة.' : 'Enter all six digits.'); return; }
    const id = ($('#telegramId').value || localStorage.getItem('marnah:lastId') || '').trim();
    verifying = true;
    $('#verifyBtn').disabled = true;
    try {
      const r = await fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telegramId: id, code }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'رمز غير صحيح');
      session = d.user || { via: 'telegram', telegramId: d.telegramId || id };
      unread = Number(d.user?.unread || 0);
      state.prefs.consent = Boolean($('#consentBox')?.checked);
      save();
      populateAccount();
      loadMessages();
      hydrateUserdata();
      showLoginStep(3);
      $('#successText').textContent = unread > 0
        ? (state.lang === 'ar' ? 'تم تسجيل الدخول، ووصلتك رسالة جديدة من مرناه. تجدها في «رسائلي».' : 'Signed in. A new message from Marnah is waiting in your inbox.')
        : (state.lang === 'ar' ? 'تم تسجيل الدخول بنجاح. قائمتك وتقدمك أصبحا جاهزين.' : 'Signed in. Your list and progress are ready.');
      toast(state.lang === 'ar' ? 'تم تسجيل الدخول عبر تيليجرام' : 'Signed in with Telegram', 'ok');
      sendActivity('تسجيل الدخول', 'مرناه');
      startResend(0);
    } catch (e) {
      loginError(2, e.message || 'تعذر التحقق');
      clearOtp();
      $$('#otpWrap .otp-input')[0]?.focus();
    } finally {
      verifying = false;
      $('#verifyBtn').disabled = false;
    }
  }
  async function logout() {
    if (serverUp && session && !session.local) {
      try { await pushUserdata(); } catch {}
      try { await fetch('/api/logout', { method: 'POST' }); } catch {}
    }
    localStorage.removeItem('marnah:local');
    inbox = [];
    unread = 0;
    updateLoggedOut();
    showLoginStep(1);
    toast(state.lang === 'ar' ? 'تم تسجيل الخروج' : 'Signed out');
  }
  function bindOtp() {
    const inputs = $$('#otpWrap .otp-input');
    inputs.forEach((inp, i) => {
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(-1);
        inp.classList.toggle('fill', Boolean(inp.value));
        if (inp.value && i < inputs.length - 1) inputs[i + 1].focus();
        if (otpValue().length === 6) setTimeout(verifyCode, 260);
      });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Backspace' && !inp.value && i > 0) { inputs[i - 1].focus(); inputs[i - 1].value = ''; inputs[i - 1].classList.remove('fill'); }
        if (e.key === 'ArrowLeft' && i > 0) inputs[i - 1].focus();
        if (e.key === 'ArrowRight' && i < inputs.length - 1) inputs[i + 1].focus();
        if (e.key === 'Enter') verifyCode();
      });
      inp.addEventListener('paste', e => {
        const txt = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (!txt) return;
        e.preventDefault();
        inputs.forEach((x, n) => { x.value = txt[n] || ''; x.classList.toggle('fill', Boolean(x.value)); });
        (inputs[Math.min(txt.length, 5)] || inputs[5]).focus();
        if (txt.length === 6) setTimeout(verifyCode, 200);
      });
    });
  }
  function openProfile() {
    if (!session) { openLogin(); return; }
    populateAccount();
    renderProfileSources();
    openOverlay('profileOverlay');
  }
  function renderProfileSources() {
    const box = $('#profileSources');
    if (!box) return;
    box.innerHTML = state.sources.length ? state.sources.map((s, i) => `<div class="provider-inline" style="cursor:default"><span class="pi-name" style="white-space:normal">${esc(s.label)}<small style="display:block;color:var(--muted-2);font-size:8.5px">${s.tmdbId ? '#' + esc(s.tmdbId) : (state.lang === 'ar' ? 'عام' : 'global')}</small></span><button class="icon-btn" data-del-src="${i}" aria-label="حذف" style="width:26px;height:26px">${icon('trash')}</button></div>`).join('')
      : `<div class="no-providers">${state.lang === 'ar' ? 'لا توجد مصادر مضافة بعد. أضف رابط MP4/HLS تملك حق بثّه.' : 'No custom sources yet.'}</div>`;
  }

  /* ---------------- library ---------------- */
  let libTab = 'favorites';
  function openLibrary(tab) {
    libTab = tab || 'favorites';
    renderLibrary();
    openOverlay('libraryOverlay');
  }
  function updateLibraryCounts() {
    const fav = state.favorites.length, hist = state.history.length, free = freeItems.length;
    if ($('#favCount')) $('#favCount').textContent = num(fav);
    if ($('#histCount')) $('#histCount').textContent = num(hist);
    if ($('#libFavStat')) $('#libFavStat').textContent = num(fav);
    if ($('#libHistStat')) $('#libHistStat').textContent = num(hist);
    if ($('#libFreeStat')) $('#libFreeStat').textContent = num(free);
  }
  function renderLibrary() {
    $$('#libTabs button').forEach(b => b.classList.toggle('on', b.dataset.libt === libTab));
    const grid = $('#libGrid');
    if (!grid) return;
    let items = [];
    if (libTab === 'favorites') items = state.favorites.map(x => ({ item: x, progress: state.history.find(h => h.key === keyOf(x))?.progress }));
    else if (libTab === 'history') items = state.history.map(x => ({ item: x.item, progress: x.progress }));
    else items = freeItems.map(x => ({ item: x, progress: 0 }));
    if (!items.length) {
      const copy = {
        favorites: [state.lang === 'ar' ? 'قائمتك فارغة' : 'Your list is empty', state.lang === 'ar' ? 'اضغط على ♡ في أي فيلم أو مسلسل لتحفظه هنا.' : 'Tap ♡ on any title to save it here.'],
        history: [state.lang === 'ar' ? 'لم تبدأ أي مشاهدة بعد' : 'Nothing watched yet', state.lang === 'ar' ? 'ابدأ فيلماً من مكتبة مرناه وسنحفظ تقدمك تلقائياً.' : 'Start a film and we will save your progress.'],
        free: [state.lang === 'ar' ? 'المكتبة فارغة' : 'Library is empty', ''],
      }[libTab];
      grid.style.display = 'block';
      grid.innerHTML = `<div class="lib-empty"><div class="li-icon">${icon(libTab === 'history' ? 'clock' : libTab === 'free' ? 'bolt' : 'heart')}</div><h3>${copy[0]}</h3><p>${copy[1]}</p><button class="btn btn-primary btn-sm" data-act="${libTab === 'free' ? 'openFree' : 'search'}">${libTab === 'free' ? (state.lang === 'ar' ? 'استكشف المكتبة' : 'Explore library') : (state.lang === 'ar' ? 'ابحث عن عمل' : 'Find something')}</button></div>`;
      return;
    }
    grid.style.display = '';
    grid.innerHTML = items.map(({ item, progress }) => {
      const it = register({ ...item });
      if (!it) return '';
      let html = cardHTML(it);
      if (libTab === 'favorites') html = html.replace('</article>', `<button class="lib-remove" data-act="remove-fav" data-key="${keyOf(it)}" title="إزالة" aria-label="إزالة">${icon('close')}</button></article>`);
      if (progress) html = html.replace('<div class="preview-slot"></div>', `<div class="preview-slot"></div><div class="card-progress"><i style="width:${progress}%"></i></div>`);
      return html;
    }).join('');
    updateSaveButtons();
  }

  /* ---------------- surprise ---------------- */
  async function surprise() {
    toast(state.lang === 'ar' ? 'نختار لك شيئاً…' : 'Picking something…');
    try {
      let pool = [];
      const d = await tmdb('/trending/all/week', { page: 1 + Math.floor(Math.random() * 3) });
      pool = (d.results || []).filter(x => x.media_type !== 'person' && x.poster_path && Number(x.vote_average) >= 6);
      if (!pool.length) pool = freeItems;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) openDetail(keyOf(pick));
    } catch {
      const pick = freeItems[Math.floor(Math.random() * freeItems.length)];
      if (pick) openDetail(keyOf(pick));
    }
  }

  /* ---------------- language / prefs ---------------- */
  function applyPrefs() {
    document.documentElement.classList.toggle('reduce-motion', Boolean(state.prefs.motion));
    $('#prefPreview')?.classList.toggle('on', Boolean(state.prefs.preview));
    $('#prefMotion')?.classList.toggle('on', Boolean(state.prefs.motion));
    $('#prefConsent')?.classList.toggle('on', Boolean(state.prefs.consent));
    $('#consentToggle')?.classList.toggle('on', Boolean(state.prefs.consent));
    $('#prefLang') && ($('#prefLang').textContent = state.lang === 'ar' ? 'العربية' : 'English');
  }
  function applyI18n() {
    const ar = state.lang === 'ar';
    document.documentElement.lang = state.lang;
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    const keyed = {
      brandSub: ar ? 'عالمك السينمائي' : 'YOUR CINEMA WORLD',
      navHome: ar ? 'الرئيسية' : 'Home', navMovies: ar ? 'أفلام' : 'Movies',
      navShows: ar ? 'مسلسلات' : 'Series', navAnime: ar ? 'الأنمي' : 'Anime',
      navExplore: ar ? 'استكشف' : 'Explore', navList: ar ? 'قائمتي' : 'My list',
      searchPlaceholderShort: ar ? 'ابحث عن فيلم أو مسلسل…' : 'Search movies and series…',
      watchNow: ar ? 'شاهد الآن' : 'Watch now', trailer: ar ? 'الإعلان' : 'Trailer',
    };
    $$('[data-i18n]').forEach(el => { const val = keyed[el.dataset.i18n]; if (val) el.textContent = val; });
    $('#langBtn').textContent = ar ? 'EN' : 'ع';
    const si = $('#searchInput');
    if (si) si.placeholder = ar ? 'ابحث عن فيلم، مسلسل، أو ممثل…' : 'Search movies, series, people…';
    const triggerSpan = $('#searchTrigger span');
    if (triggerSpan) triggerSpan.textContent = ar ? 'ابحث عن فيلم أو مسلسل…' : 'Search movies and series…';
    // Translate (or restore) every other piece of the interface.
    translateDocument(!ar);
    applyPrefs();
    syncNavGlow();
  }
  function syncNavGlow() {
    const nav = $('.nav-main'), glow = $('#navGlow'), active = nav?.querySelector('button.active');
    if (!nav || !glow) return;
    if (!active) { glow.style.opacity = '0'; return; }
    const navRect = nav.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (!navRect.width || !activeRect.width) { requestAnimationFrame(syncNavGlow); return; }
    glow.style.left = `${activeRect.left - navRect.left}px`;
    glow.style.width = `${activeRect.width}px`;
    glow.style.opacity = '1';
  }
  async function toggleLang() {
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    save();
    applyI18n();
    cache.clear();
    exploreCache.clear();
    trendingPromise = null;
    Object.keys(rowLoaded).forEach(k => delete rowLoaded[k]);
    heroItems = [];
    ['popularRow', 'showsRow', 'arabicRow', 'topRow', 'upcomingRow'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = skeletonRow(6); });
    // Genre names come from TMDB in the active language, so refresh them first.
    await loadGenres();
    renderExploreStats();
    loadHero();
    renderAllRows();
    renderFreeRows();
    renderMoods();
    renderCollections();
    renderContinue();
    renderLibrary();
    if ($('#animePage') && !$('#animePage').hidden) renderAnime();
    if (session) populateAccount(); else updateLoggedOut();
    if ($('#exploreOverlay')?.classList.contains('open')) renderExplore($('#exploreFilters .chip.on')?.dataset.exfilter || 'all');
    if ($('#detailOverlay')?.classList.contains('open') && detailKey) openDetail(detailKey);
    if ($('#searchOverlay')?.classList.contains('open') && search.q) loadSearchPage(true);
    if ($('#watchOverlay')?.classList.contains('open') && watch.item) { renderWatchHeader(); renderWatchEpisodes(); }
    applyI18n();
    toast(state.lang === 'ar' ? 'تم التبديل إلى العربية' : 'Switched to English');
  }

  /* ---------------- offline ---------------- */
  let offlineShown = false;
  function showOffline() {
    if (offlineShown) return;
    offlineShown = true;
    $('#offlineBar').classList.add('show');
    setTimeout(() => $('#offlineBar').classList.remove('show'), 9000);
  }

  /* ---------------- events ---------------- */
  function scrollToId(id) {
    if (id === 'home') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const el = document.getElementById(id);
    if (!el) return;
    if (el.classList.contains('hidden')) el.classList.remove('hidden');
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function scrollRow(id, dir) {
    const row = document.getElementById(id);
    if (!row) return;
    const card = row.querySelector('.card');
    const step = card ? card.getBoundingClientRect().width + 16 : 300;
    const rtl = document.documentElement.dir === 'rtl';
    try { row.scrollBy({ left: (rtl ? -1 : 1) * dir * step * 2.7, behavior: 'smooth' }); }
    catch { row.scrollLeft += (rtl ? -1 : 1) * dir * step * 2.7; }
  }
  function resumeFromCard(card) {
    if (!card) return false;
    const key = card.dataset.resumeKey;
    if (!key) return false;
    const entry = state.history.find(h => h.key === key);
    const item = getItem(key) || (entry?.item ? register({ ...entry.item }) : null);
    if (!item) return false;
    const season = Number(card.dataset.resumeSeason) || Number(entry?.season) || undefined;
    const episode = Number(card.dataset.resumeEpisode) || Number(entry?.episode) || undefined;
    openWatch(item, { season, episode });
    return true;
  }
  function handleAction(act, el, e) {
    switch (act) {
      case 'home': goHome(); break;
      case 'anime': openAnime(); break;
      case 'anime-close': closeAnime(); break;
      case 'search': openSearch(); break;
      case 'library': openLibrary(el?.dataset?.tab || 'favorites'); break;
      case 'openFree': openLibrary('free'); break;
      case 'explore': openExplore(el?.dataset?.exfilter || 'all'); break;
      case 'profile': openProfile(); break;
      case 'messages': openMessages(); break;
      case 'login': openLogin(); break;
      case 'surprise': surprise(); break;
      case 'shortcuts': openOverlay('shortcutsOverlay'); break;
      case 'card-watch': {
        const card = el.closest('.card');
        if (resumeFromCard(card)) break;
        const item = getItem(card?.dataset.key);
        if (item) openWatch(item, { data: detailData && keyOf(detailData) === keyOf(item) ? detailData : null });
        break;
      }
      case 'card-info': { const card = el.closest('.card'); if (card) openDetail(card.dataset.key); break; }
      case 'card-save': { const item = getItem(el.dataset.saveKey); if (item) toggleFavorite(item); break; }
      case 'result-save': { const item = getItem(el.dataset.saveKey); if (item) toggleFavorite(item); break; }
      case 'result-open': { const row = el.closest('.result'); if (row) openDetail(row.dataset.resultKey); break; }
      case 'remove-fav': { e.stopPropagation(); const item = getItem(el.dataset.key); if (item) { toggleFavorite(item, true); renderLibrary(); toast(state.lang === 'ar' ? 'أزلناه من قائمتك' : 'Removed'); } break; }
      case 'hero-play': { const item = getItem($('#heroPlay').dataset.key) || heroItems[heroIndex]; if (item) openWatch(item, {}); break; }
      case 'hero-trailer': { const item = getItem($('#heroTrailer').dataset.key) || heroItems[heroIndex]; if (item) openWatch(item, { mode: 'trailer' }); break; }
      case 'hero-save': { const item = getItem($('#heroSave').dataset.key) || heroItems[heroIndex]; if (item) toggleFavorite(item); break; }
      case 'hero': if (el.dataset.hero != null) setHero(Number(el.dataset.hero)); break;
      default: break;
    }
  }
  function bindEvents() {
    syncNavGlow();
    window.addEventListener('resize', syncNavGlow, { passive: true });
    document.fonts?.ready.then(syncNavGlow).catch(() => {});
    const navMain = $('.nav-main');
    if (navMain) {
      new MutationObserver(syncNavGlow).observe(navMain, { subtree: true, attributes: true, attributeFilter: ['class'] });
      if ('ResizeObserver' in window) new ResizeObserver(syncNavGlow).observe(navMain);
    }
    document.addEventListener('click', e => {
      // menus close
      if (!e.target.closest('.player-controls')) closeMenus();
      const niceBtn = e.target.closest('.nice-select-btn');
      if (niceBtn) {
        const wrap = niceBtn.closest('.nice-select');
        const open = !wrap.classList.contains('open');
        closeNiceSelects(wrap);
        wrap.classList.toggle('open', open);
        niceBtn.setAttribute('aria-expanded', String(open));
        return;
      }
      const niceOpt = e.target.closest('[data-nice-value]');
      if (niceOpt) { chooseNiceOption(niceOpt); return; }
      if (!e.target.closest('.nice-select')) closeNiceSelects();
      const actEl = e.target.closest('[data-act]');
      if (actEl) {
        if (actEl.dataset.act !== 'hero' && actEl.dataset.act !== 'remove-fav') e.stopPropagation();
        handleAction(actEl.dataset.act, actEl, e);
        return;
      }
      const closeEl = e.target.closest('[data-close]');
      if (closeEl) { closeOverlay(closeEl.dataset.close); return; }
      const scrollEl = e.target.closest('[data-scroll]');
      if (scrollEl) {
        $$('.nav-main button').forEach(b => b.classList.toggle('active', b === scrollEl));
        $$('.bottom-nav button').forEach(b => b.classList.toggle('on', b === scrollEl));
        if (scrollEl.hasAttribute('data-close-explore')) closeOverlay('exploreOverlay');
        scrollToId(scrollEl.dataset.scroll);
        if (e.target.closest('.bottom-nav')) { /* keep menu */ }
        return;
      }
      const exFilter = e.target.closest('#exploreFilters [data-exfilter]');
      if (exFilter) { renderExplore(exFilter.dataset.exfilter); return; }
      const browseEl = e.target.closest('[data-browse]');
      if (browseEl) {
        const extra = {};
        if (browseEl.dataset.start) extra.start = Number(browseEl.dataset.start);
        if (browseEl.dataset.decade) extra.start = Number(browseEl.dataset.decade);
        openBrowse(browseEl.dataset.browse, extra);
        return;
      }
      const retryAnime = e.target.closest('[data-retry-anime]');
      if (retryAnime) { renderAnime(true, animeState.filter); return; }
      const animeChip = e.target.closest('#animeFilters [data-anime]');
      if (animeChip) { renderAnime(true, animeChip.dataset.anime); return; }
      const retryRow = e.target.closest('[data-retry-row]');
      if (retryRow) {
        const id = retryRow.dataset.retryRow;
        const el = document.getElementById(id);
        if (el) el.innerHTML = skeletonRow(6);
        delete rowLoaded[id];
        runRow(id);
        return;
      }
      const rowBtn = e.target.closest('[data-scroll-row]');
      if (rowBtn) { scrollRow(rowBtn.dataset.scrollRow, Number(rowBtn.dataset.dir)); return; }
      const heroDot = e.target.closest('[data-hero]');
      if (heroDot) { setHero(Number(heroDot.dataset.hero), true); return; }
      const qEl = e.target.closest('[data-q]');
      if (qEl) { setSearchQuery(qEl.dataset.q); return; }
      const freeKey = e.target.closest('[data-free-key]');
      if (freeKey) { openDetail(freeKey.dataset.freeKey); closeOverlay('searchOverlay'); return; }
      const mood = e.target.closest('[data-mood]');
      if (mood) { openGenre(mood.dataset.mood, mood.dataset.moodTitle); return; }
      const result = e.target.closest('[data-result-key]');
      if (result) { if (search.q) pushRecent(search.q); openDetail(result.dataset.resultKey); return; }
      const card = e.target.closest('.card');
      if (card) {
        if (card.closest('#continueRow') && resumeFromCard(card)) return;
        openDetail(card.dataset.key);
        return;
      }
      const libt = e.target.closest('[data-libt]');
      if (libt) { libTab = libt.dataset.libt; renderLibrary(); return; }
      const saveB = e.target.closest('[data-save-key]');
      if (saveB) { const item = getItem(saveB.dataset.saveKey); if (item) toggleFavorite(item); return; }
    });

    $('#searchTrigger').addEventListener('click', () => openSearch());
    $('#surpriseBtn').addEventListener('click', surprise);
    $('#langBtn').addEventListener('click', toggleLang);
    $('#profileBtn').addEventListener('click', () => { if (session) openProfile(); else openLogin(); });
    $('#mailBtn')?.addEventListener('click', openMessages);
    $('#markAllReadBtn')?.addEventListener('click', markAllMessagesRead);
    $('#watchShareBtn')?.addEventListener('click', () => {
      const it = watch.item;
      if (!it) return;
      const url = location.origin + location.pathname + '?title=' + encodeURIComponent(keyOf(it));
      if (navigator.share) navigator.share({ title: titleOf(it), url }).catch(() => {});
      else { navigator.clipboard?.writeText(url).then(() => toast(state.lang === 'ar' ? 'نُسخ رابط المشاهدة' : 'Watch link copied', 'ok')).catch(() => {}); }
    });
    $('#heroPlay').addEventListener('click', () => { const item = heroItems[heroIndex]; if (item) openWatch(item, {}); });
    $('#heroTrailer').addEventListener('click', () => { const item = heroItems[heroIndex]; if (item) openWatch(item, { mode: 'trailer' }); });
    $('#heroExplore').addEventListener('click', () => openExplore('all'));
    $('#heroSave').addEventListener('click', () => { const item = heroItems[heroIndex]; if (item) toggleFavorite(item); });
    $('#year').textContent = new Date().getFullYear();

    // search
    let searchTimer = null;
    const onQuery = () => {
      search.q = $('#searchInput').value.trim();
      clearTimeout(searchTimer);
      if (!search.q) {
        search.items = [];
        if (search.browse) { $('#searchResultsWrap').hidden = false; $('#searchHome').hidden = true; loadSearchPage(true); }
        else { $('#searchResultsWrap').hidden = true; $('#searchHome').hidden = false; renderSearchHome(); }
        return;
      }
      $('#searchResultsWrap').hidden = false;
      $('#searchHome').hidden = true;
      search.page = 0;
      renderSearchLoading(t('loading'));
      searchTimer = setTimeout(() => loadSearchPage(true), 220);
    };
    $('#searchInput').addEventListener('input', onQuery);
    $('#searchInput').addEventListener('keydown', e => {
      if (e.key === 'Enter' && search.items.length) { pushRecent(search.q); openDetail(keyOf(search.items[0])); }
    });
    $('#typeChips').addEventListener('click', e => {
      const chip = e.target.closest('[data-type]');
      if (!chip) return;
      search.type = chip.dataset.type;
      $$('#typeChips .chip').forEach(c => c.classList.toggle('on', c === chip));
      search.page = 0;
      if (search.type === 'free' && !search.q) { search.browse = { kind: 'free', label: state.lang === 'ar' ? 'داخل المشغل' : 'In player' }; $('#searchHome').hidden = true; $('#searchResultsWrap').hidden = false; loadSearchPage(true); }
      else if (search.q) { renderSearchLoading(t('loading')); loadSearchPage(true); }
      else if (search.browse) { search.browse.type = search.type === 'tv' ? 'tv' : 'movie'; loadSearchPage(true); }
      else if (search.type !== 'free') openBrowse(search.type === 'tv' ? 'tv' : 'movie');
    });
    $('#sortSelect').addEventListener('change', e => { search.sort = e.target.value; if (search.q || search.browse) loadSearchPage(true); });
    $('#yearSelect').addEventListener('change', e => { search.year = e.target.value; if (search.q || search.browse) loadSearchPage(true); });
    $('#loadMoreBtn').addEventListener('click', () => loadSearchPage(false));
    $('#animeMoreBtn')?.addEventListener('click', () => renderAnime(false));
    $('#clearRecent').addEventListener('click', () => { state.recent = []; save(); $('#recentWrap').hidden = true; });

    // detail interactions
    $('#detailSheet').addEventListener('click', e => {
      const tab = e.target.closest('[data-dtab]');
      if (tab) {
        $$('#detailTabs .dtab').forEach(b => b.classList.toggle('on', b === tab));
        $$('.dpanel').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== tab.dataset.dtab));
        const epList = $('#episodeList');
        if (tab.dataset.dtab === 'episodes' && detailData && epList && !epList.dataset.loaded) {
          const n = Number($('#seasonSelect')?.value || 1); loadSeason(n); epList.dataset.loaded = '1';
        }
        return;
      }
      const fep = e.target.closest('[data-freedact="episode"]');
      if (fep && detailData) {
        openWatch(detailData, { season: Number(fep.dataset.season), episode: Number(fep.dataset.episode), data: detailData });
        return;
      }
      const dact = e.target.closest('[data-dact]');
      if (dact) {
        const a = dact.dataset.dact;
        if (a === 'watch') { const it = detailData || getItem(detailKey); if (it) { const opts = { data: detailData, pickServerId: dact.dataset.srcId || undefined }; if (dact.dataset.season) opts.season = Number(dact.dataset.season); if (dact.dataset.episode) opts.episode = Number(dact.dataset.episode); openWatch(it, opts); } }
        else if (a === 'add-source') { const it = detailData || getItem(detailKey); if (it) openWatch(it, { data: detailData, openSource: true }); }
        else if (a === 'trailer') { openWatch(detailData || getItem(detailKey), { data: detailData, mode: 'trailer' }); }
        else if (a === 'save') { const it = detailData || getItem(detailKey); if (it) { toggleFavorite(it); const b = dact; b.innerHTML = icon(isFavorite(it) ? 'heart-fill' : 'plus'); } }
        else if (a === 'share') {
          const it = detailData || getItem(detailKey);
          const url = location.origin + location.pathname + '?title=' + encodeURIComponent(keyOf(it));
          if (navigator.share) navigator.share({ title: titleOf(it), url }).catch(() => {});
          else { navigator.clipboard?.writeText(url).then(() => toast(state.lang === 'ar' ? 'نُسخ الرابط' : 'Link copied', 'ok')).catch(() => {}); }
        }
        else if (a === 'episode') {
          const it = detailData || getItem(detailKey);
          const seasonNo = Number(dact.dataset.season || $('#seasonSelect')?.value || 1);
          const epNo = Number(dact.dataset.ep);
          if (it && epNo) openWatch(it, { data: detailData, season: seasonNo, episode: epNo });
          else rowToast();
        }
        return;
      }
      const genre = e.target.closest('[data-genre]');
      if (genre) { openGenreByName(genre.dataset.genre); return; }
    });
    $('#detailSheet').addEventListener('change', e => {
      if (e.target.id === 'seasonSelect') { const el = $('#episodeList'); if (el) delete el.dataset.loaded; loadSeason(Number(e.target.value)); }
      if (e.target.id === 'freeSeasonSelect' && detailData) renderFreeEpisodeList(detailData, Number(e.target.value));
    });
    function rowToast() { toast(state.lang === 'ar' ? 'افتح تبويب المصادر وأضف رابطاً تملك حق بثّه' : 'Open the Sources tab and add a link you are licensed to stream'); }

    // moods delegated above; add source in profile
    $('#profileAddSource') && $('#pSrcSave').addEventListener('click', () => {
      const label = $('#pSrcLabel').value.trim() || (state.lang === 'ar' ? 'مصدري' : 'My source');
      const url = $('#pSrcUrl').value.trim();
      if (!/^https?:\/\//i.test(url)) { toast(state.lang === 'ar' ? 'رابط غير صالح' : 'Invalid URL', 'err'); return; }
      state.sources.push({ label, url, quality: 'Auto', at: Date.now() });
      save(); renderProfileSources();
      $('#pSrcLabel').value = ''; $('#pSrcUrl').value = '';
      toast(state.lang === 'ar' ? 'أُضيف المصدر' : 'Source added', 'ok');
    });
    $('#profileSources').addEventListener('click', e => {
      const b = e.target.closest('[data-del-src]');
      if (b) { state.sources.splice(Number(b.dataset.delSrc), 1); save(); renderProfileSources(); toast(state.lang === 'ar' ? 'حُذف المصدر' : 'Source deleted'); }
    });

    // preferences
    const bindToggle = (sel, key) => { const el = $(sel); if (!el) return; el.addEventListener('click', () => { state.prefs[key] = !state.prefs[key]; save(); applyPrefs(); if (key === 'motion') applyPrefs(); }); };
    bindToggle('#prefPreview', 'preview');
    bindToggle('#prefMotion', 'motion');
    bindToggle('#prefConsent', 'consent');
    $('#consentToggle')?.addEventListener('click', () => { state.prefs.consent = !state.prefs.consent; save(); applyPrefs(); });
    $('#prefLang').addEventListener('click', toggleLang);
    $('#exportData').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), favorites: state.favorites, history: state.history, sources: state.sources }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'marnah-data.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(state.lang === 'ar' ? 'جارٍ تنزيل بياناتك' : 'Downloading your data', 'ok');
    });
    $('#clearData').addEventListener('click', () => {
      if (!confirm(state.lang === 'ar' ? 'هل تريد مسح قائمتك وسجل مشاهدتك نهائياً؟' : 'Clear your list and history?')) return;
      state.favorites = []; state.history = []; state.positions = {};
      save(); renderContinue(); updateLibraryCounts(); renderLibrary();
      toast(state.lang === 'ar' ? 'تم مسح البيانات المحلية' : 'Local data cleared', 'ok');
    });
    $('#logoutBtn').addEventListener('click', () => { closeOverlay('profileOverlay'); logout(); });
    $('#logoutBtn2').addEventListener('click', logout);

    // login events
    $$('#authTabs [data-auth-tab]').forEach(b => b.addEventListener('click', () => setAuthTab(b.dataset.authTab)));
    $('#authModeSwitch').addEventListener('click', () => setAuthMode(authMode === 'register' ? 'login' : 'register'));
    $('#localAuthBtn').addEventListener('click', submitLocalAuth);
    $('#authLogin').addEventListener('keydown', e => { if (e.key === 'Enter') submitLocalAuth(); });
    $('#authPassword').addEventListener('keydown', e => { if (e.key === 'Enter') submitLocalAuth(); });
    $('#authName').addEventListener('keydown', e => { if (e.key === 'Enter') submitLocalAuth(); });
    $('#togglePass').addEventListener('click', () => {
      const inp = $('#authPassword');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('#togglePass').textContent = show ? (state.lang === 'ar' ? 'إخفاء' : 'Hide') : (state.lang === 'ar' ? 'إظهار' : 'Show');
    });
    $('#guestBtn').addEventListener('click', () => localGuest($('#authLogin').value));
    $('#sendCodeBtn').addEventListener('click', () => requestCode());
    $('#verifyBtn').addEventListener('click', verifyCode);
    $('#resendBtn').addEventListener('click', () => requestCode({ resend: true }));
    $('#changeIdBtn').addEventListener('click', () => { showLoginStep(1); clearOtp(); $('#telegramId').focus(); });
    $('#helpToggle').addEventListener('click', () => { $('#helpToggle').classList.toggle('on'); $('#helpBody').classList.toggle('on'); });
    $('#helpToggle2').addEventListener('click', () => { $('#helpToggle2').classList.toggle('on'); $('#helpBody2').classList.toggle('on'); });
    $('#idHelpToggle').addEventListener('click', () => { $('#idHelp').classList.toggle('on'); });
    $('#enterSiteBtn').addEventListener('click', () => { closeOverlay('loginOverlay'); showLoginStep(4); });
    $('#telegramId').addEventListener('keydown', e => { if (e.key === 'Enter') requestCode(); });

    // keyboard
    document.addEventListener('keydown', e => {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      if (e.key === 'Escape') {
        if ($('.nice-select.open')) { closeNiceSelects(); e.preventDefault(); return; }
        if (closeTopOverlay()) { e.preventDefault(); return; }
        if (animePageOpen()) { closeAnime(); e.preventDefault(); return; }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('#searchOverlay').classList.contains('open')) openSearch(); $('#searchInput').focus(); return; }
      if (e.key === '/' && !typing) { e.preventDefault(); openSearch(); return; }
      if (e.key.toLowerCase() === 'r' && !typing && !overlayStack.length) { e.preventDefault(); surprise(); return; }
      if ($('#watchOverlay').classList.contains('open') && !typing) {
        const v = video();
        if (e.key === ' ') { e.preventDefault(); if (v.paused) v.play().catch(() => {}); else v.pause(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - 10); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); }
        else if (e.key.toLowerCase() === 'm') { v.muted = !v.muted; $('#btnMute').innerHTML = icon(v.muted ? 'mute' : 'volume'); }
        else if (e.key.toLowerCase() === 'f') { $('#btnFull').click(); }
      }
    });

    // poster quick-view
    document.addEventListener('mouseover', e => {
      const c = e.target.closest('.card');
      if (!c || c.contains(e.relatedTarget)) return;
      if (e.relatedTarget?.closest?.('#posterPop')) return;
      queuePosterPop(c);
    });
    document.addEventListener('mouseout', e => {
      const c = e.target.closest('.card');
      if (!c || c.contains(e.relatedTarget)) return;
      if (e.relatedTarget?.closest?.('#posterPop')) return;
      schedulePosterHide();
    });
    window.addEventListener('resize', positionPosterPop, { passive: true });

    // parallax-ish header
    window.addEventListener('scroll', () => {
      $('#header').classList.toggle('scrolled', window.scrollY > 30);
      if (pop.el && !pop.el.hidden) hidePosterPop(true);
    }, { passive: true });

    // Keep the top navigation honest: highlight the section actually in view.
    const navSections = ['home', 'movies', 'shows', 'continueSection']
      .map(id => document.getElementById(id)).filter(Boolean);
    if ('IntersectionObserver' in window && navSections.length) {
      const navIo = new IntersectionObserver(entries => {
        const visible = entries.filter(en => en.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const id = visible.target.id;
        $$('.nav-main button').forEach(b => {
          const on = id === 'shows' ? b.dataset.browse === 'tv'
            : id === 'continueSection' ? b.dataset.scroll === 'home'
            : b.dataset.scroll === id;
          b.classList.toggle('active', on);
        });
      }, { rootMargin: '-45% 0px -45% 0px', threshold: [0, .25, .5, 1] });
      navSections.forEach(el => navIo.observe(el));
    }

    // deep link
    const qs = new URLSearchParams(location.search);
    if (qs.get('q')) { setTimeout(() => { openSearch(); $('#searchInput').value = qs.get('q'); setSearchQuery(qs.get('q')); }, 500); }
    if (qs.get('title')) { setTimeout(() => openDetail(qs.get('title')), 650); }
  }
  function setSearchQuery(q) {
    $('#searchInput').value = q;
    search.q = q;
    search.browse = null;
    $('#searchHome').hidden = true;
    $('#searchResultsWrap').hidden = false;
    $('#searchResultsWrap') && openOverlay('searchOverlay');
    renderSearchLoading(t('loading'));
    loadSearchPage(true);
    $('#searchInput').focus();
  }
  function openGenreByName(name) {
    // TMDB genre ids for the two catalogs
    const all = [...(genres.movie || []), ...(genres.tv || [])];
    const g = all.find(x => x.name === name);
    if (g) openGenre(g.id, name);
  }

  /* ---------------- poster quick-view popup ---------------- */
  function posterPopAllowed() {
    return state.prefs.preview && !state.prefs.motion && !overlayStack.length && !matchMedia('(hover: none)').matches;
  }
  function queuePosterPop(card) {
    if (!posterPopAllowed() || !card?.dataset.key) return;
    clearTimeout(pop.timer);
    clearTimeout(pop.hideTimer);
    pop.timer = setTimeout(() => openPosterPop(card), 320);
  }
  function schedulePosterHide() {
    clearTimeout(pop.timer);
    clearTimeout(pop.hideTimer);
    pop.hideTimer = setTimeout(() => hidePosterPop(), 180);
  }
  function cancelPosterHide() {
    clearTimeout(pop.hideTimer);
  }
  function hidePosterPop(force = false) {
    clearTimeout(pop.timer);
    clearTimeout(pop.hideTimer);
    clearTimeout(pop.trailerTimer);
    if (!pop.el) return;
    pop.token++;
    pop.el.hidden = true;
    pop.el.setAttribute('aria-hidden', 'true');
    pop.el.classList.remove('trailer-live');
    $('#popTrailerSlot').classList.remove('on');
    $('#popTrailerSlot').innerHTML = '';
    pop.item = null;
    pop.anchor = null;
  }
  async function loadPosterTrailer(item, token, manual = false) {
    if (!item || token !== pop.token || pop.item !== item || !pop.el || pop.el.hidden) return false;
    const slot = $('#popTrailerSlot');
    if (!slot) return false;
    const type = typeOf(item);
    const id = item.tmdbId || item.id;
    let key = pickTrailer(item._videos?.results || item.videos?.results || []);
    if (!key && id) {
      try {
        const d = await tmdb(`/${type}/${id}/videos`);
        key = pickTrailer(d?.results || []);
      } catch {}
    }
    if (token !== pop.token || pop.item !== item || pop.el.hidden) return false;
    if (!key) {
      if (manual) toast(state.lang === 'ar' ? 'لا يتوفر إعلان لهذا العمل الآن' : 'No trailer is available for this title right now');
      return false;
    }
    const source = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&showinfo=0&iv_load_policy=3&disablekb=1&playsinline=1&loop=1&playlist=${encodeURIComponent(key)}`;
    slot.innerHTML = `<iframe src="${source}" title="${esc(titleOf(item))} — ${state.lang === 'ar' ? 'إعلان' : 'trailer'}" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" tabindex="-1"></iframe>`;
    slot.classList.add('on');
    pop.el.classList.add('trailer-live');
    const tag = $('#popPreviewTag');
    if (tag) tag.textContent = state.lang === 'ar' ? 'الإعلان' : 'Trailer';
    return true;
  }
  function openPosterPop(card) {
    if (!card?.isConnected || !posterPopAllowed()) return;
    const item = getItem(card.dataset.key);
    if (!item) return;
    pop.el = $('#posterPop');
    if (!pop.el) return;
    clearTimeout(pop.hideTimer);
    clearTimeout(pop.trailerTimer);
    pop.item = item;
    pop.anchor = card;
    pop.token++;
    const token = pop.token;
    const free = isFree(item);
    const rating = Number(item.vote_average || 0);
    const eps = episodeCount(item);
    const year = dateOf(item);
    const genreList = (state.lang === 'ar' ? item._genresAr : item._genresEn) || [];
    const typeName = eps ? t('series') : typeLabel(item);
    $('#popArt').style.backgroundImage = `url("${img(item.backdrop_path || item.poster_path, 'w780')}")`;
    $('#popTitle').textContent = titleOf(item);
    $('#popBadges').innerHTML = `
      ${eps ? `<span class="c-badge type">${t('series')}</span>` : ''}
      ${rating > 0 ? `<span class="c-badge rating">${icon('star')}${rating.toFixed(1)}</span>` : ''}
      ${hasArabicSubs(item._subs) ? `<span class="c-badge ar">AR</span>` : ''}`;
    $('#popMeta').innerHTML = `
      ${year ? `<span class="num">${year}</span><i class="dot-sep"></i>` : ''}
      <span>${esc(typeName)}</span>
      ${eps ? `<i class="dot-sep"></i><span>${countLabel(eps, 'ep', 'eps')}</span>` : `<i class="dot-sep"></i><span>${runtimeText(item._runtime || item.runtime)}</span>`}
      ${free ? `<i class="dot-sep"></i><span class="star">${icon('server')}${num((item._servers || []).length)} ${state.lang === 'ar' ? 'سيرفر' : 'servers'}</span>` : ''}`;
    $('#popOverview').textContent = overviewOf(item) || (state.lang === 'ar' ? 'لا يتوفر وصف قصير لهذا العمل.' : 'No short overview available.');
    $('#popChips').innerHTML = (genreList.length ? genreList : [typeName]).slice(0, 4).map(g => `<span class="pop-chip">${esc(g)}</span>`).join('');
    $('#popWatch').innerHTML = `${icon('play')}<span>${free ? (eps ? (state.lang === 'ar' ? 'شاهد الحلقة الأولى' : 'Play episode 1') : t('watch')) : (state.lang === 'ar' ? 'التفاصيل' : 'Details')}</span>`;
    $('#popSave').innerHTML = icon(isFavorite(item) ? 'heart-fill' : 'plus');
    $('#popSave').classList.toggle('on', isFavorite(item));
    $('#popTrailer').style.display = 'inline-flex';
    $('#popTrailerSlot').classList.remove('on');
    $('#popTrailerSlot').innerHTML = '';
    pop.el.classList.remove('trailer-live');
    const previewTag = $('#popPreviewTag');
    if (previewTag) previewTag.textContent = state.lang === 'ar' ? 'بوستر · الإعلان خلال ٣ ثوانٍ' : 'Poster · trailer in 3s';
    pop.el.hidden = false;
    pop.el.setAttribute('aria-hidden', 'false');
    positionPosterPop();
    requestAnimationFrame(positionPosterPop);
    const from = card.getBoundingClientRect();
    const to = pop.el.getBoundingClientRect();
    if (!state.prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
      const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
      const sx = Math.max(.22, Math.min(1, from.width / Math.max(1, to.width)));
      const sy = Math.max(.2, Math.min(1, from.height / Math.max(1, to.height)));
      pop.el.animate([
        { transformOrigin: 'center center', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: .35, filter: 'blur(2px)' },
        { transformOrigin: 'center center', transform: 'translate(0, 0) scale(1)', opacity: 1, filter: 'blur(0)' },
      ], { duration: 340, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
    pop.trailerTimer = setTimeout(() => loadPosterTrailer(item, token), 3000);
  }
  function positionPosterPop() {
    if (!pop.el || pop.el.hidden || !pop.anchor) return;
    const r = pop.anchor.getBoundingClientRect();
    const w = pop.el.offsetWidth || 430;
    const h = pop.el.offsetHeight || 400;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = Math.min(Math.max(11, r.left + r.width / 2 - w / 2), vw - w - 11);
    let top = r.bottom + 10;
    if (top + h > vh - 12) top = r.top - h - 10;
    if (top < 80) top = Math.min(vh - h - 12, 80);
    pop.el.style.left = `${Math.max(8, left)}px`;
    pop.el.style.top = `${Math.max(8, top)}px`;
    const origin = Math.min(Math.max(28, r.left + r.width / 2 - left), w - 28);
    pop.el.style.setProperty('--pop-origin', `${origin}px top`);
  }
  function bindPosterPop() {
    const el = $('#posterPop');
    if (!el) return;
    el.addEventListener('mouseenter', cancelPosterHide);
    el.addEventListener('mouseleave', schedulePosterHide);
    $('#popWatch').addEventListener('click', () => {
      const it = pop.item;
      hidePosterPop(true);
      if (it) {
        if (isFree(it)) openWatch(it, { mode: 'free' });
        else openDetail(keyOf(it));
      }
    });
    $('#popTrailer').addEventListener('click', () => {
      const it = pop.item;
      if (!it) return;
      clearTimeout(pop.trailerTimer);
      loadPosterTrailer(it, pop.token, true);
    });
    $('#popSave').addEventListener('click', () => {
      const it = pop.item;
      if (!it) return;
      toggleFavorite(it);
      $('#popSave').innerHTML = icon(isFavorite(it) ? 'heart-fill' : 'plus');
      $('#popSave').classList.toggle('on', isFavorite(it));
    });
    $('#popInfo').addEventListener('click', () => {
      const it = pop.item;
      hidePosterPop(true);
      if (it) openDetail(keyOf(it));
    });
  }

  /* ---------------- boot ---------------- */
  async function loadGenres() {
    try {
      const [m, tv] = await Promise.all([tmdb('/genre/movie/list'), tmdb('/genre/tv/list')]);
      genres = { movie: m.genres || [], tv: tv.genres || [] };
    } catch {}
  }
  function fillSkeletons() {
    ['popularRow', 'showsRow', 'arabicRow', 'topRow', 'upcomingRow'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = skeletonRow(6); });
  }
  async function boot() {
    seedFree();
    fillSkeletons();
    renderFreeRows();
    renderMoods();
    renderContinue();
    updateLibraryCounts();
    applyI18n();
    startI18nObserver();
    bindEvents();
    bindPlayer();
    bindPosterPop();
    bindOtp();
    fillLoginArt();
    detectSession();
    setInterval(() => { if (session && !session.local) loadMessages(); }, 60_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && session && !session.local) loadMessages(); });
    loadGenres();
    loadHero();
    runRow('popularRow');
    observeRows();
    renderExploreStats();
    if (!isHttp) {
      serverUp = false;
      $('#offlineBar').classList.add('show');
      setTimeout(() => $('#offlineBar').classList.remove('show'), 9000);
    }
    const lastId = localStorage.getItem('marnah:lastId');
    if (lastId) $('#telegramId').value = lastId;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
