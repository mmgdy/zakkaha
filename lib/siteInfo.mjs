// Public information is kept outside the private/local-profile experience.
export const SITE_ORIGIN='https://zakkaha.baytzaki.com'
export const CONTACT_EMAIL='info@baytzaki.com'
export const infoPages={
  about:{
    ar:{title:'عن زكّاها',intro:'رفيق يومي للعبادة والتأمل وبناء العادات.',sections:[
      ['رسالتنا','يساعدك زكّاها على تنظيم تلاوة القرآن والأذكار والصلاة والقبلة، وتتبع العادات والتحديات، وتدوين تأملاتك اليومية، وحساب تقدير الزكاة.'],
      ['المحتوى والمصادر','نعرض نصوص القرآن والأذكار مع المصادر المتاحة، ونربط بمحتوى خارجي للتعلم. رفيقي مساعد بالذكاء الاصطناعي، وليس جهة إفتاء أو بديلاً عن عالم مؤهل.'],
      ['المطور','زكّاها مشروع من Baytzaki.com. نرحّب بالبلاغات عن الأخطاء والمقترحات.'],
      ['خارطة الطريق','تسجيل الدخول بالبريد الإلكتروني وGoogle ومزامنة البيانات السحابية الآمنة من التحسينات المستقبلية المقترحة. هذه الميزات غير متاحة حالياً.']
    ]},
    en:{title:'About Zakkaha',intro:'A daily companion for worship, reflection and building habits.',sections:[
      ['Our purpose','Zakkaha helps you organize Quran reading, adhkar, prayers and Qibla, track habits and challenges, reflect in a personal journal, and estimate zakat.'],
      ['Content and sources','We display Quran and remembrance texts with available references and link to external learning material. The AI companion is not a fatwa service or a substitute for a qualified scholar.'],
      ['Developer','Zakkaha is a project by Baytzaki.com. Bug reports and suggestions are welcome.'],
      ['Roadmap','Email and Google sign-in and secure cloud synchronization are proposed future improvements. These features are not currently available.']
    ]}
  },
  contact:{
    ar:{title:'تواصل معنا',intro:'للمساعدة والإبلاغ عن مشكلة أو اقتراح تحسين.',sections:[
      ['الدعم الفني','راسلنا على info@baytzaki.com للدعم والاستفسارات الخاصة، أو استخدم رابط بلاغات المشروع أدناه للإبلاغ عن خطأ تقني. يرجى ذكر الجهاز والمتصفح ووصف المشكلة. البلاغات على GitHub علنية.'],
      ['الخصوصية','لا تضع اسمك الكامل أو بيانات حساب أو نصوص يومياتك أو محادثاتك أو أي بيانات شخصية في بلاغ عام.']
    ]},
    en:{title:'Contact',intro:'For help, bug reports or suggestions.',sections:[
      ['Technical support','Email info@baytzaki.com for support and private inquiries, or use the project issue tracker below to report a technical problem. Include your device, browser and a description of the issue. GitHub issues are public.'],
      ['Privacy','Do not post your full name, account details, journal entries, conversations or other personal information in a public report.']
    ]}
  },
  privacy:{
    ar:{title:'سياسة الخصوصية',intro:'توضح هذه الصفحة طريقة تعامل إصدار الويب الحالي مع بياناتك.',sections:[
      ['الملف الشخصي وبيانات الحساب','يعمل الإصدار الحالي بملف محلي أو كضيف، ولا يطلب حساباً بالبريد الإلكتروني أو Google. الاسم والهدف اليومي والتقدم والإعدادات محفوظة في متصفحك، ولا تتم مزامنتها مع حساب سحابي في هذا الإصدار.'],
      ['اليوميات والعادات','تُحفظ يومياتك وسجل العادات والتحديات وعلامات القراءة محلياً في متصفحك. لا يرفع التطبيق نصوص اليوميات تلقائياً إلى خدمة المحادثة. تجنب استخدام جهاز مشترك لكتابة معلومات حساسة، فقد يتمكن من يستخدم ملف المتصفح نفسه من الوصول إليها.'],
      ['رفيقي والصوت','عند إرسال رسالة، تُرسل الرسالة وسياق المحادثة الأخير إلى خادم زكّاها ومزود الذكاء الاصطناعي (OpenAI أو Groq بحسب التوفر). لا يرسل إصدار الويب الحالي الاسم أو الهدف تلقائياً ضمن طلب المحادثة. قد تحتوي الرسائل التي تكتبها أو سجل المحادثات القديمة على هذه المعلومات. قد ترسل خدمات الصوت أو التعرّف على التلاوة النص أو المقطع الصوتي للمزود لتقديم الميزة المطلوبة. لا تدخل معلومات سرية أو بيانات الآخرين.'],
      ['الموقع والإشعارات','يمكنك اختيار إتاحة الموقع لحساب مواقيت الصلاة والقبلة وتفعيل الإشعارات. تُحفظ إعدادات المواقيت محلياً، ويمكنك تغيير الأذونات من إعدادات جهازك أو متصفحك.'],
      ['الخدمات الخارجية','تُحمّل بعض النصوص والتلاوات والبحث والفيديوهات من خدمات خارجية، ومنها الدرر السنية وYouTube. عند استخدامها قد تتلقى تلك الخدمات معلومات الطلب وفق سياساتها الخاصة. وقد تعالج استضافة الموقع ومزودو الخدمات سجلات تقنية لدعم تشغيله وأمانه.'],
      ['حديث اليوم','تُحفظ إجابتك وتاريخها في هذا المتصفح لحساب النقاط وأيام الإجابات الصحيحة المتتالية. المشاركة تشمل الحديث ومصدره دون إجاباتك.'],
      ['حاسبة الزكاة','القيم المالية التي تدخلها في الحاسبة تُحسب في الصفحة فقط ولا تُرسل إلى الخادم أو تُحفظ محلياً بواسطة الحاسبة.'],
      ['الاحتفاظ والتحكم','تبقى البيانات المحلية حتى تُحذف من إعدادات المتصفح أو التطبيق. مسح بيانات الموقع قد يحذف اليوميات والتقدم نهائياً؛ احتفظ بنسخة مما تحتاجه أولاً. لا يحدد هذا الإصدار مدة موحدة لاحتفاظ مقدمي الخدمات الخارجية بالطلبات؛ راجع سياساتهم.'],
      ['الاستفسارات','راسل info@baytzaki.com للاستفسار بشأن الخصوصية. لا ترسل يومياتك أو بيانات حساسة إلا عند الضرورة وبطريقة آمنة.']
    ]},
    en:{title:'Privacy Policy',intro:'How the current web version handles your information.',sections:[
      ['Profile and account data','The current version uses a local profile or guest access and does not require an email or Google account. Your name, daily focus, progress and settings are stored in your browser, not synchronized to an online account in this version.'],
      ['Journal and habits','Journal entries, habit and challenge records, and reading bookmarks are stored locally in your browser. The app does not automatically upload journal text to the companion service. Avoid writing sensitive information on a shared device: others using the same browser profile may be able to access it.'],
      ['Companion and voice','When you send a message, the message and recent conversation context are sent to Zakkaha’s server and an AI provider (OpenAI or Groq, depending on availability). The current web version does not automatically include your name or focus in chat requests. Information can still appear in messages you write or earlier chat history. Voice or recitation recognition features may send text or an audio clip to a provider to deliver the requested feature. Do not enter secrets or other people’s personal data.'],
      ['Location and notifications','You can choose to allow location for prayer times and Qibla and enable notifications. Prayer settings are saved locally; permissions can be changed in your device or browser settings.'],
      ['External services','Some texts, recitations, searches and videos use external services, including Dorar and YouTube. These services may receive request information under their own policies. Website hosting and service providers may also process technical logs for operation and security.'],
      ['Hadith of the Day','Your answer and its date are stored in this browser to calculate points and consecutive correct days. Sharing includes the reading and its source without your answers.'],
      ['Zakat calculator','Financial values entered into the calculator are computed in the page only; the calculator does not send them to the server or store them locally.'],
      ['Retention and control','Local data remains until removed through your browser or app settings. Clearing site data may permanently remove journals and progress; keep a copy of anything you need first. This version does not set a uniform retention period for external provider requests; consult their policies.'],
      ['Questions','Email info@baytzaki.com with privacy questions. Do not send journal entries or sensitive information unless necessary and through a secure method.']
    ]}
  },
  terms:{
    ar:{title:'شروط الاستخدام',intro:'يرجى قراءة هذه الشروط عند استخدام زكّاها.',sections:[
      ['الاستخدام المقصود','زكّاها أداة مساعدة يومية للتعلم والتنظيم والتأمل. استخدمه بصورة قانونية لا تضر بالآخرين أو بالخدمة.'],
      ['لا يُعد إفتاءً','المحتوى والردود الآلية للتثقيف العام، وليست فتوى شخصية أو مشورة طبية أو قانونية أو مالية. استشر أهل الاختصاص وتحقق من النصوص والمراجع الأصلية. مواقيت الصلاة المحسوبة تقديرية وقد تختلف عن الجداول المحلية.'],
      ['البيانات والتوفر','حافظ على جهازك وبياناتك المحلية. قد تتعطل بعض الخدمات الخارجية أو تتغير. لا نضمن توفر كل ميزة في كل وقت أو خلو المحتوى من الأخطاء.'],
      ['الروابط الخارجية','الخدمات والمحتوى الخارجي تخضع لشروط الجهات المقدمة لها. راجع شروطها قبل استخدامها.'],
      ['التحديثات والتواصل','قد تُحدّث هذه الصفحة مع تطور التطبيق. تواصل معنا للإبلاغ عن أخطاء أو طلب توضيح.']
    ]},
    en:{title:'Terms of Use',intro:'Please read these terms when using Zakkaha.',sections:[
      ['Intended use','Zakkaha is a daily learning, organization and reflection tool. Use it lawfully and without harming others or the service.'],
      ['Not a fatwa','Content and automated replies are for general education, not a personal fatwa or medical, legal or financial advice. Consult qualified professionals and verify original texts and references. Calculated prayer times are estimates and may differ from local schedules.'],
      ['Data and availability','Protect your device and locally stored information. External services may change or become unavailable. We do not guarantee uninterrupted access or that all content is error-free.'],
      ['External links','Third-party content and services are subject to their own terms. Review them before use.'],
      ['Updates and contact','This page may be updated as the app evolves. Contact us to report errors or ask for clarification.']
    ]}
  }
}
export const infoKeys=Object.keys(infoPages)
