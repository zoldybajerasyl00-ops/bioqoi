# BioQoi сайты – Netlify нұсқасы

## Ішінде не бар
- `index.html` – сайт (ҚАЗ / РУС / ENG): өнім, нәтижелер, тәжірибе фотолары, ИИ-кеңесші (фото талдаумен),
  жүн тапсыру картасы, фермер кабинеті (ИИ жоспар), тапсырыс (WhatsApp / Kaspi), блог.
- `blog/` – 3 мақала (үш тілде), `img/` – жоба презентациясындағы тәжірибе фотолары.
- `netlify/functions/advisor.mjs` – сайттағы ИИ (Google Gemini). `/api/advisor`
- `netlify/functions/telegram.mjs` – Telegram бот. `/api/telegram`
- `netlify/lib/gemini.mjs` – ортақ ИИ логикасы және жоба деректері (FACTS).
- `robots.txt`, `sitemap.xml` – SEO.

Кілттер кодта ЖОҚ. Олар тек Netlify → Site configuration → Environment variables ішінде тұрады.

## 1. Сайтты шығару (GitHub арқылы – ұсынылады)
1. GitHub-та жаңа репозиторий ашып, осы папканың ішіндегісін жүктеңіз.
2. app.netlify.com → Add new site → Import an existing project → GitHub → репозиторий.
3. Build command: бос. Publish directory: `.` → Deploy.
Немесе компьютерден: `npm i -g netlify-cli`, `netlify login`, папка ішінде `netlify deploy --prod`.
Сүйреп салу (Netlify Drop) функцияларды жинамауы мүмкін: онда ИИ мен Telegram жұмыс істемейді.

## 2. Айнымалылар (Site configuration → Environment variables)
| Key | Мәні |
|---|---|
| GEMINI_API_KEY | aistudio.google.com-дағы кілт |
| GEMINI_MODEL | (міндетті емес) модель аты, әдепкі `gemini-4-argon` |
| TELEGRAM_BOT_TOKEN | @BotFather берген токен |
| TELEGRAM_ADMIN_CHAT_ID | (міндетті емес) тапсырыстар келетін чат ID. Оның орнына ботқа `/admin TELEGRAM_SECRET` деп бір рет жазуға болады |
| TELEGRAM_SECRET | өзіңіз ойлап тапқан ұзын кездейсоқ сөз (тек әріп, сан, _ және -) |
Қосқаннан кейін: Deploys → Trigger deploy.

## 3. Тапсырыс батырмалары (index.html ішіндегі CONFIG)
Файлдың `<script>` бөлімінің басында:
    const CONFIG={whatsapp:"",kaspi:"",telegram:""};
- whatsapp: нөмір тек цифрмен, мысалы "77001234567".
- kaspi: Kaspi Pay-де сатушы ретінде тіркелгеннен кейінгі төлем сілтемесі (https://...).
- telegram: бот аты @-сыз, мысалы "bioqoi_bot" (сайтта сілтеме шығады).
Бос тұрса, батырмалар «әлі қосылмаған» деп көрсетеді.

## 4. Telegram бот
1. Telegram-да @BotFather → /newbot → токенді TELEGRAM_BOT_TOKEN-ге қойыңыз.
2. Сайт шыққаннан кейін браузерде бір рет ашыңыз (TOKEN, SECRET, сайт адресін ауыстырып):
   https://api.telegram.org/botTOKEN/setWebhook?url=https://YOUR-SITE.netlify.app/api/telegram&secret_token=SECRET
3. Ботқа /start жазып, сұрақ немесе өсімдік фотосын жіберіңіз.

## 5. SEO
- `robots.txt` және `sitemap.xml` ішіндегі `YOUR-SITE.netlify.app`-ты нақты адреспен ауыстырыңыз.
- Google Search Console-ге сайтты қосып, sitemap.xml жіберіңіз.

## 6. Деректер туралы
- Бағалар болжамды. Жеткізу тарифі – үлгі (`ZONE` айнымалысы, index.html), нақты тасымалдаушы бағасымен ауыстырыңыз.
- Карта – жобадағы «Жүн банкі» жоспары: пункттер әлі ашылмаған.
- Пікірлер бөлімі бос: нақты пікірлерді тек иелерінің рұқсатымен қосыңыз.
- Жоспарлар (фермер кабинеті) тек пайдаланушының браузерінде сақталады.

## Қауіпсіздік
- Кілттерді index.html-ге, GitHub-қа немесе чатқа жазбаңыз.
- Кілт ашылып қалса, оны бірден өшіріп, жаңасын жасаңыз.
- Google Cloud-та кілтті тек Generative Language API-мен шектеп, бюджет ескертуін қойыңыз.
