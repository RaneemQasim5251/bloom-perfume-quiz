// BLOOM — Quiz + Smart Matching + Instant/Streaming Narrative (Arabic)
// Model setup (Ollama)
const MODEL_NAME   = 'qwen2.5:3b-instruct';
  const API_ENDPOINT = 'http://localhost:11434/api/generate';

// ============= أسئلة الاختبار =============
const QUESTIONS = [
  { q: 'يومك يشبه أي لحظة؟', o: ['قهوة الصبح مع أول ضوء','جمعة وضحك مع الأهل','جلسة هادية آخر الليل','حماس وطاقة تتحرك'] },
  { q: 'إحساسك عن نفسك الحين:', o: ['أنيق ومرتب','دافي وقريب','مليان نشاط','غامض ويشد الانتباه'] },
  { q: 'الروائح اللي تفضلها عادة:', o: ['خشب دافي','ورد طبيعي','فانيلا أو حلاوة','جديد ومختلف'] },
  { q: 'كيف تحب الناس تذكرك لما تمر ريحتك؟', o: ['رسالة حب','طاقة في المكان','إحساس أمان','لغز جذاب'] }
];

// ============= أوزان السمات للمطابقة =============
const WEIGHTS = { accord: 3, vibe: 2, time: 1, season: 1 };

// كلمة → سِمَة (لتطبيع أي نص حر مستقبلاً)
const SYN_MAP = {
  // accords
  'خشبي': ['خشب','اخشاب','صندل','أرز','cedar','sandal'],
  'زهري': ['ورد','فل','ياسمين','جاردينيا','نرجس','زهور','rose','jasmine'],
  'فانيلا': ['فانيليا','حلاوة','سكر','vanilla'],
  'حمضي': ['حمضيات','برغموت','ليمون','مندرين','برتقال','bergamot','citrus'],
  'مسكي': ['مسك','musky','musk'],
  'عنبر': ['عنبرى','amber','ambery'],
  'مدخن': ['دخان','smoke','بخور','incense'],
  'عودي': ['عود','oud','كشميري'],
  'جلدي': ['جلد','leather'],
  'فاكهي': ['فواكه','توت','تفاح','فاكهة','fruity'],
  'حار': ['بهارات','spicy','توابل','هيل','زعفران'],
  'بودري': ['بودرة','powdery'],

  // vibe
  'أنيق': ['فخم','ترف','راقي','elegant','classy'],
  'دافي': ['دافئ','دفء','دفاي','warm','cosy'],
  'نشيط': ['طاقة','حيوية','energetic','active'],
  'غامض': ['غموض','mysterious','مثير','mystery'],
  'رومانسية': ['حب','حنان','romantic','love'],
  'هدوء': ['سكون','راحة','استرخاء','calm'],
  'انتعاش': ['منعش','fresh','نقاء','برودة'],
  'قوة': ['حضور','قوي','assertive','bold'],

  // time
  'نهار': ['صباح','الظهر','day','morning'],
  'مساء': ['ليل','سهرة','evening','night'],

  // season
  'ربيع': ['spring'],
  'صيف': ['summer','حر'],
  'خريف': ['autumn','fall'],
  'شتاء': ['winter','برد']
};
const FEATURE_VOCAB = Object.keys(SYN_MAP);

// ============= تحميل قاعدة العطور =============
let PERFUMES = [];

async function loadPerfumes() {
  try {
    const response = await fetch('./data/perfumes.json');
    PERFUMES = await response.json();
    console.log('تم تحميل', PERFUMES.length, 'عطر');
  } catch (error) {
    console.error('خطأ في تحميل العطور:', error);
    // Fallback data
    PERFUMES = [
      {
        name: "Darley Arabian – دارلي",
        accords: ["خشبي", "جلدي", "شرقي"],
        vibe: ["أصيل", "قوة"],
        time: ["مساء"],
        season: ["شتاء", "خريف"]
      },
      {
        name: "Mirage – ميراج",
        accords: ["شرقي", "فانيلا", "فاكهي"],
        vibe: ["غامض", "حالم"],
        time: ["مساء"],
        season: ["خريف", "شتاء"]
      },
      {
        name: "Star Saheel – نجم سهيل",
        accords: ["خشبي", "حلو", "باتشولي"],
        vibe: ["ترف", "رومانسية"],
        time: ["مساء"],
        season: ["شتاء"]
      }
    ];
  }
}

// ============= تحويل الإجابات إلى سمات =============
function answersToAttributes(ans) {
  const at = { accords: new Set(), vibe: new Set(), time: new Set(), season: new Set() };
  
  // Q1
  if (ans[0] === 0) { at.time.add('نهار'); at.vibe.add('انتعاش'); }
  if (ans[0] === 1) { at.vibe.add('قوة'); at.vibe.add('نشيط'); }
  if (ans[0] === 2) { at.time.add('مساء'); at.vibe.add('هدوء'); }
  if (ans[0] === 3) { at.vibe.add('نشيط'); at.vibe.add('قوة'); }
  
  // Q2
  if (ans[1] === 0) at.vibe.add('أنيق');
  if (ans[1] === 1) at.vibe.add('دافي');
  if (ans[1] === 2) at.vibe.add('نشيط');
  if (ans[1] === 3) at.vibe.add('غامض');
  
  // Q3
  if (ans[2] === 0) at.accords.add('خشبي');
  if (ans[2] === 1) at.accords.add('زهري');
  if (ans[2] === 2) at.accords.add('فانيلا');
  if (ans[2] === 3) at.accords.add('حمضي');
  
  // Q4
  if (ans[3] === 0) at.vibe.add('رومانسية');
  if (ans[3] === 1) at.vibe.add('قوة');
  if (ans[3] === 2) at.vibe.add('هدوء');
  if (ans[3] === 3) at.vibe.add('غامض');
  
  return at;
}

// ============= بناء المتجهات والقياس =============
function featuresToVector(families) {
  const v = new Array(FEATURE_VOCAB.length).fill(0);
  const fams = {
    accord: Array.from(families.accords || []),
    vibe: Array.from(families.vibe || []),
    time: Array.from(families.time || []),
    season: Array.from(families.season || [])
  };
  
  for (const fam of ['accord', 'vibe', 'time', 'season']) {
    const w = WEIGHTS[fam];
    for (const feat of fams[fam]) {
      const i = FEATURE_VOCAB.indexOf(feat);
      if (i > -1) v[i] += w;
    }
  }
  return v;
}

function perfumeToVector(p) {
  const fam = { accords: new Set(), vibe: new Set(), time: new Set(), season: new Set() };
  (p.accords || []).forEach(x => fam.accords.add(x));
  (p.vibe || []).forEach(x => fam.vibe.add(x));
  (p.time || []).forEach(x => fam.time.add(x));
  (p.season || []).forEach(x => fam.season.add(x));
  return featuresToVector(fam);
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-9);
}

// ============= التوصية =============
  function scorePerfumes(answers, topN = 3) {
  const profile = answersToAttributes(answers);
  const userVec = featuresToVector(profile);
  const scored = PERFUMES.map(p => ({ p, score: cosine(userVec, perfumeToVector(p)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .map(x => x.p);
  return { top: scored, profile };
}

// ============= توليد "قصير جدًا" وفوري (Fallback) =============
function generateInstantNarrative(profile, picks) {
  const tone = profile.vibe.values().next().value || 'قوة';
  const time = profile.time.values().next().value || 'مساء';
  const season = profile.season.values().next().value || 'كل الفصول';
  const p = picks[0];
  
  const lead = {
    'رومانسية': 'قلبك يسبق ريحتك، وخطوتك تحكي.',
    'قوة': 'حضورك يوقّع اسمك قبل السلام.',
    'هدوء': 'سكينة تمشي على مهل… وتترك المكان على مزاجك.',
    'انتعاش': 'نسمة تصحّي المزاج وتلمع يومك.'
  }[tone] || 'حضورك فريد، وهذا العطر يختمه بأناقة.';
  
  return `${lead} ${p.name} مناسب لـ${time} ويبان جماله في ${season}.`;
}

// ============= بث لحظي من Ollama =============
function buildShortPrompt(profile, topPick) {
  const tone = profile.vibe.values().next().value || 'قوة';
  const time = profile.time.values().next().value || 'مساء';
  const season = profile.season.values().next().value || 'كل الفصول';
  
  return `اكتب سطرين فقط بالعربية، شاعريين ومباشرين، بدون ذكر أي مكونات أو نوتات.
المزاج: ${tone}، الوقت: ${time}، الموسم: ${season}.
اسم العطر: ${topPick.name}.
الهدف: وصف إحساس يخلّي العميل يرتبط بالعطر فورًا.`;
}

async function streamNarrativeShort(profile, picks, onChunk, onDone, onError, signal) {
  const top = picks[0];
  const prompt = buildShortPrompt(profile, top);
  
  try {
    const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL_NAME,
        prompt,
        stream: true,
        keep_alive: '30m',
        options: { num_predict: 60, num_ctx: 1024, temperature: 0.8, top_p: 0.9 }
      }),
      signal
    });
    
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.response) onChunk(msg.response);
          if (msg.done) { onDone && onDone(); return; }
        } catch (_) {}
      }
    }
    onDone && onDone();
  } catch (e) { onError && onError(e); }
}

// ============= واجهة الاستخدام =============
const qs = s => document.querySelector(s);

// Wait for DOM to load
document.addEventListener('DOMContentLoaded', async () => {
  console.log('BLOOM App Loading...');
  
  // Load perfumes first
  await loadPerfumes();
  
  // Get DOM elements
  const elIntro = qs('#intro');
  const elQuiz = qs('#quiz');
  const elRes = qs('#results');
  const elProgress = qs('#progressBar');
  const elQText = qs('#qText');
  const elOpts = qs('#options');
  const elPrev = qs('#prevBtn');
  const elNext = qs('#nextBtn');
  const elStart = qs('#startBtn');
  const elRestart = qs('#restartBtn');
  const elPicks = qs('#picks');
  const elWhy = qs('#why');
  const elToggle = qs('#aiToggle');

  let idx = 0;
  const answers = [];

  function renderQuestion() {
    const total = QUESTIONS.length;
    if (elProgress) elProgress.style.width = `${(idx / total) * 100}%`;
    if (elQText) elQText.textContent = QUESTIONS[idx].q;
    if (elOpts) {
      elOpts.innerHTML = '';
      QUESTIONS[idx].o.forEach((opt, i) => {
        const b = document.createElement('button');
        b.className = 'option';
        b.textContent = opt;
        b.onclick = () => {
          answers[idx] = i;
          [...elOpts.children].forEach(c => c.classList.remove('selected'));
          b.classList.add('selected');
          if (elNext) elNext.disabled = false;
        };
        elOpts.appendChild(b);
      });
    }
    if (elPrev) elPrev.disabled = idx === 0;
    if (elNext) {
      elNext.textContent = (idx === total - 1) ? 'النتيجة' : 'التالي';
      elNext.disabled = answers[idx] === undefined;
    }
  }

  function renderPicks(top) {
    if (elPicks) {
      elPicks.innerHTML = top.map(p => `
        <article class="card-perf">
          <h3>${p.name}</h3>
          <div class="badges">
            ${[...(p.vibe || []), ...(p.time || []), ...(p.season || [])]
              .slice(0, 8).map(t => `<span class='badge'>${t}</span>`).join('')}
          </div>
        </article>
      `).join('');
    }
  }

  // Event Listeners
  if (elStart) {
    elStart.addEventListener('click', async () => {
      if (elIntro) elIntro.hidden = true;
      if (elQuiz) elQuiz.hidden = false;
      idx = 0;
      renderQuestion();
    });
  }

  if (elPrev) {
    elPrev.addEventListener('click', () => {
      if (idx > 0) {
        idx--;
        renderQuestion();
      }
    });
  }

  if (elNext) {
    elNext.addEventListener('click', async () => {
      if (answers[idx] === undefined) return;
      const last = idx === QUESTIONS.length - 1;
      if (!last) {
        idx++;
        renderQuestion();
        return;
      }

      // نتائج
      if (elQuiz) elQuiz.hidden = true;
      if (elRes) elRes.hidden = false;
      if (elProgress) elProgress.style.width = '100%';

      const { top, profile } = scorePerfumes(answers, 3);
      renderPicks(top);

      // وصف قصير جدًا - الذكاء الاصطناعي يعمل تلقائياً
      if (elWhy) elWhy.textContent = 'جاري توليد وصف شخصي...'; // رسالة تحميل
      
      // بث + مهلة 3 ثانية → فfallback
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        controller.abort();
        if (elWhy && elWhy.textContent === 'جاري توليد وصف شخصي...') {
          elWhy.textContent = generateInstantNarrative(profile, top);
        }
      }, 3000);

      streamNarrativeShort(
        profile,
        top,
        chunk => { 
          if (elWhy) {
            if (elWhy.textContent === 'جاري توليد وصف شخصي...') {
              elWhy.textContent = chunk;
            } else {
              elWhy.textContent += chunk;
            }
          }
        },
        () => { clearTimeout(timeout); },
        () => {
          clearTimeout(timeout);
          if (elWhy && elWhy.textContent === 'جاري توليد وصف شخصي...')
            elWhy.textContent = generateInstantNarrative(profile, top);
        },
        controller.signal
      );
    });
  }

  if (elRestart) {
    elRestart.addEventListener('click', () => {
      window.location.reload();
    });
  }

  console.log('BLOOM App Loaded Successfully!');
});
