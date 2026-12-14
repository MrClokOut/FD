<script setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { db } from './firebase';
import { doc, onSnapshot, setDoc, addDoc, collection, updateDoc, increment, getDocs, writeBatch, getDoc } from 'firebase/firestore';

// ==========================================
// 0. ЗВУКОВОЙ ДВИЖОК (Web Audio API)
// ==========================================
let audioCtx = null;
const isSoundEnabled = ref(true);
const lastAnswer = ref(null);
function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', volume = 0.15, delay = 0) {
  if (!isSoundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);

  gain.gain.setValueAtTime(volume, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration);
}

function playSound(type) {
  if (!isSoundEnabled.value) return;

  switch (type) {
    case 'click':
      playTone(600, 0.08, 'triangle', 0.1);
      break;
    case 'dice':
      for (let i = 0; i < 5; i++) {
        playTone(200 + Math.random() * 400, 0.05, 'square', 0.05, i * 0.15);
      }
      break;
    case 'move':
      playTone(440, 0.1, 'sine', 0.15);
      playTone(660, 0.15, 'sine', 0.15, 0.08);
      break;
    case 'correct':
      playTone(523.25, 0.15, 'sine', 0.15, 0);
      playTone(659.25, 0.15, 'sine', 0.15, 0.12);
      playTone(783.99, 0.3, 'sine', 0.18, 0.24);
      break;
    case 'wrong':
      playTone(300, 0.2, 'sawtooth', 0.12, 0);
      playTone(220, 0.35, 'sawtooth', 0.12, 0.18);
      break;
    case 'wheel':
      for (let i = 0; i < 8; i++) {
        playTone(800 - i * 50, 0.08, 'triangle', 0.08, i * 0.09);
      }
      break;
    case 'skip':
      playTone(400, 0.2, 'sawtooth', 0.12, 0);
      playTone(300, 0.2, 'sawtooth', 0.12, 0.18);
      playTone(200, 0.35, 'sawtooth', 0.12, 0.36);
      break;
    case 'turn':
      playTone(880, 0.12, 'sine', 0.12);
      playTone(660, 0.18, 'sine', 0.12, 0.1);
      break;
    case 'question':
      playTone(700, 0.12, 'triangle', 0.12);
      playTone(900, 0.2, 'triangle', 0.12, 0.12);
      break;
    case 'win':
      playTone(523.25, 0.2, 'square', 0.12, 0);
      playTone(659.25, 0.2, 'square', 0.12, 0.18);
      playTone(783.99, 0.2, 'square', 0.12, 0.36);
      playTone(1046.5, 0.5, 'square', 0.15, 0.54);
      break;
  }
}

// ==========================================
// 1. СОСТОЯНИЕ ИГРЫ
// ==========================================
const hostScreen = ref('vhod');
const gameState = ref('welcome');
const gameDocRef = doc(db, 'game', 'status');

const playerName = ref('');
const selectedTeam = ref(null);
const teams = [
  { id: 1, title: '1 команда', class: 'team-yellow' },
  { id: 2, title: '2 команда', class: 'team-green' },
  { id: 3, title: '3 команда', class: 'team-blue' },
  { id: 4, title: '4 команда', class: 'team-red' }
];

const playersList = ref([]);
const teamsList = ref([]);
const lastRoll = ref(0);
const playerDocId = ref(null);
const isRolling = ref(false);
const currentTurn = ref(1);
const lastAction = ref('');

const activeEvent = ref(null);
const showEvent = ref(false);
const currentQuestion = ref(null);
const currentWheelOutcome = ref(null);
const usedQuestionIds = ref([]);

// Карта команд по клеткам (вместо 48 фильтров в шаблоне)
const teamsByPosition = computed(() => {
  const map = {};
  for (const t of teamsList.value) {
    const pos = (((Number(t.position) || 0) % 48) + 48) % 48;
    if (!map[pos]) map[pos] = [];
    map[pos].push(t);
  }
  return map;
});

function teamsAt(pos) {
  return teamsByPosition.value[pos] || [];
}

const sortedTeams = computed(() => {
  return [...teamsList.value].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
});

function getTeamNameById(id) {
  if (!id) return '';
  const team = teams.find(t => t.id === Number(id));
  return team ? team.title : '';
}

// Умный поиск следующего хода (с учётом пропуска)
function getNextTurn(skipId = null) {
  const activeIds = [...new Set(playersList.value.map(p => Number(p.teamId)))].sort();
  if (activeIds.length === 0) return { nextTurn: 1, skipped: false };

  let currentIdx = activeIds.indexOf(Number(currentTurn.value));
  if (currentIdx === -1) currentIdx = activeIds.length - 1;

  let nextIdx = (currentIdx + 1) % activeIds.length;
  let nextId = activeIds[nextIdx];

  let skipped = false;
  if (skipId && nextId === Number(skipId) && activeIds.length > 1) {
    nextIdx = (nextIdx + 1) % activeIds.length;
    nextId = activeIds[nextIdx];
    skipped = true;
  }

  return { nextTurn: nextId, skipped };
}

// ==========================================
// БАЗА ВОПРОСОВ
// ==========================================
const questionBank = {
  easy: [
    { id: 101, q: "Какое животное самое высокое в мире?", options: ["Слон", "Жираф", "Кит"], correct: 1, points: 10 },
    { id: 102, q: "Из чего делают шоколад?", options: ["Из какао", "Из кофе", "Из сахара"], correct: 0, points: 10 },
    { id: 103, q: "Какой самый маленький материк на Земле?", options: ["Антарктида", "Австралия", "Европа"], correct: 1, points: 10 },
    { id: 104, q: "Какая планета находится ближе всего к Солнцу?", options: ["Венера", "Меркурий", "Марс"], correct: 1, points: 10 },
    { id: 105, q: "Сколько зубов у взрослого человека?", options: ["28", "32", "36"], correct: 1, points: 10 },
    { id: 106, q: "Сколько струн у классической гитары?", options: ["6", "7", "4"], correct: 0, points: 10 },
    { id: 107, q: "Какой цвет получится при смешивании синего и желтого?", options: ["Фиолетовый", "Оранжевый", "Зеленый"], correct: 2, points: 10 },
    { id: 108, q: "Кто написал 'Сказку о рыбаке и рыбке'?", options: ["Пушкин", "Толстой", "Крылов"], correct: 0, points: 10 },
    { id: 109, q: "В каком виде спорта используется шайба?", options: ["Футбол", "Хоккей", "Теннис"], correct: 1, points: 10 },
    { id: 110, q: "Сколько ног у паука?", options: ["6", "8", "10"], correct: 1, points: 10 },
    { id: 111, q: "Какой цветок является символом Голландии?", options: ["Роза", "Тюльпан", "Пион"], correct: 1, points: 10 },
    { id: 112, q: "Кто лечит животных?", options: ["Дантист", "Ветеринар", "Биолог"], correct: 1, points: 10 },
    { id: 113, q: "Какая планета известна как 'Красная'?", options: ["Марс", "Юпитер", "Венера"], correct: 0, points: 10 },
    { id: 114, q: "Что производят пчелы?", options: ["Молоко", "Мед", "Сок"], correct: 1, points: 10 },
    { id: 115, q: "Сколько сторон у треугольника?", options: ["3", "4", "5"], correct: 0, points: 10 },
    { id: 116, q: "Какая самая большая птица в мире?", options: ["Орел", "Страус", "Пингвин"], correct: 1, points: 10 },
    { id: 117, q: "Как называется столица Японии?", options: ["Пекин", "Сеул", "Токио"], correct: 2, points: 10 },
    { id: 118, q: "Что замерзает при 0 градусах Цельсия?", options: ["Вода", "Масло", "Спирт"], correct: 0, points: 10 },
    { id: 119, q: "Какое самое быстрое наземное животное?", options: ["Лев", "Гепард", "Лошадь"], correct: 1, points: 10 },
    { id: 120, q: "Какой газ нужен человеку для дыхания?", options: ["Углекислый газ", "Кислород", "Азот"], correct: 1, points: 10 }
  ],
  medium: [
    { id: 201, q: "В каком году началась Вторая мировая война?", options: ["1939", "1941", "1914"], correct: 0, points: 30 },
    { id: 202, q: "Самая длинная река в России?", options: ["Волга", "Обь", "Лена"], correct: 0, points: 30 },
    { id: 203, q: "Какой газ мы выдыхаем?", options: ["Кислород", "Углекислый газ", "Азот"], correct: 1, points: 30 },
    { id: 204, q: "Кто нарисовал 'Мону Лизу'?", options: ["Ван Гог", "Леонардо да Винчи", "Пикассо"], correct: 1, points: 30 },
    { id: 205, q: "Столица Австралии?", options: ["Сидней", "Мельбурн", "Канберра"], correct: 2, points: 30 },
    { id: 206, q: "Настоящее имя писателя Марка Твена?", options: ["Сэмюэл Клеменс", "Эрнест Хемингуэй", "Джек Лондон"], correct: 0, points: 30 },
    { id: 207, q: "Химический элемент с символом 'Au'?", options: ["Серебро", "Золото", "Алюминий"], correct: 1, points: 30 },
    { id: 208, q: "В какой стране находится Эйфелева башня?", options: ["Италия", "Франция", "Испания"], correct: 1, points: 30 },
    { id: 209, q: "Сколько падежей в русском языке?", options: ["5", "6", "7"], correct: 1, points: 30 },
    { id: 210, q: "Как часто проводятся Олимпийские игры?", options: ["Раз в 2 года", "Раз в 4 года", "Раз в 5 лет"], correct: 1, points: 30 },
    { id: 211, q: "Какая страна является родиной пиццы?", options: ["Франция", "Италия", "Греция"], correct: 1, points: 30 },
    { id: 212, q: "Сколько костей в теле взрослого человека?", options: ["206", "300", "150"], correct: 0, points: 30 },
    { id: 213, q: "Какой океан самый большой?", options: ["Атлантический", "Индийский", "Тихий"], correct: 2, points: 30 },
    { id: 214, q: "Кто написал роман '1984'?", options: ["Джордж Оруэлл", "Рэй Брэдбери", "Олдос Хаксли"], correct: 0, points: 30 },
    { id: 215, q: "Какая планета самая большая в Солнечной системе?", options: ["Сатурн", "Юпитер", "Нептун"], correct: 1, points: 30 }
  ],
  hard: [
    { id: 301, q: "Кто был первым президентом США?", options: ["Авраам Линкольн", "Джордж Вашингтон", "Томас Джефферсон"], correct: 1, points: 60 },
    { id: 302, q: "Какой самый распространенный элемент во Вселенной?", options: ["Кислород", "Водород", "Гелий"], correct: 1, points: 60 },
    { id: 303, q: "Какой художник отрезал себе ухо?", options: ["Сальвадор Дали", "Винсент Ван Гог", "Клод Моне"], correct: 1, points: 60 },
    { id: 304, q: "Самое глубокое озеро в мире?", options: ["Байкал", "Танганьика", "Каспийское"], correct: 0, points: 60 },
    { id: 305, q: "Кто написал роман 'Мастер и Маргарита'?", options: ["Булгаков", "Достоевский", "Набоков"], correct: 0, points: 60 },
    { id: 306, q: "Какая кость в теле человека самая маленькая?", options: ["Стремечко", "Молоточек", "Наковальня"], correct: 0, points: 60 },
    { id: 307, q: "В каком году распался СССР?", options: ["1989", "1991", "1993"], correct: 1, points: 60 },
    { id: 308, q: "В каком году был представлен первый iPhone?", options: ["2005", "2007", "2010"], correct: 1, points: 60 },
    { id: 309, q: "Какая страна имеет самую длинную береговую линию?", options: ["Россия", "Канада", "Индонезия"], correct: 1, points: 60 },
    { id: 310, q: "Какова примерная скорость света?", options: ["300 000 км/с", "150 000 км/с", "1 000 000 км/с"], correct: 0, points: 60 },
    { id: 311, q: "Кто написал 'Божественную комедию'?", options: ["Данте Алигьери", "Петрарка", "Гомер"], correct: 0, points: 60 },
    { id: 312, q: "Какое химическое вещество имеет формулу NaCl?", options: ["Сахар", "Поваренная соль", "Сода"], correct: 1, points: 60 },
    { id: 313, q: "В каком году человек впервые ступил на Луну?", options: ["1965", "1969", "1972"], correct: 1, points: 60 },
    { id: 314, q: "Кто был первой женщиной, получившей Нобелевскую премию?", options: ["Мария Кюри", "Ада Лавлейс", "Розалинд Франклин"], correct: 0, points: 60 },
    { id: 315, q: "Самая длинная кость в теле человека?", options: ["Бедренная", "Плечевая", "Локтевая"], correct: 0, points: 60 }
  ],
  crisis: [
    { id: 401, q: "У отца Мэри есть 5 дочерей: Чача, Чече, Чичи, Чочо. Как зовут пятую дочь?", options: ["Чучу", "Мэри", "Чача"], correct: 1, points: 100 },
    { id: 402, q: "Сколько месяцев в году имеют 28 дней?", options: ["Один", "Все", "Два"], correct: 1, points: 100 },
    { id: 403, q: "Что тяжелее: килограмм пуха или килограмм железа?", options: ["Железо", "Пух", "Они равны"], correct: 2, points: 100 },
    { id: 404, q: "Чем больше из нее берешь, тем больше она становится. Что это?", options: ["Яма", "Гора", "Река"], correct: 0, points: 100 },
    { id: 405, q: "Что принадлежит вам, но другие используют это чаще, чем вы?", options: ["Ваша машина", "Ваше имя", "Ваш телефон"], correct: 1, points: 100 },
    { id: 406, q: "Что идет, не двигаясь с места?", options: ["Ветер", "Время", "Вода"], correct: 1, points: 100 },
    { id: 407, q: "Что можно разбить, но нельзя починить?", options: ["Вазу", "Сердце", "Окно"], correct: 1, points: 100 },
    { id: 408, q: "Сколько раз можно вычесть 5 из 25?", options: ["Один", "Пять", "Бесконечно"], correct: 0, points: 100 },
    { id: 409, q: "Я говорю без рта и слышу без ушей. У меня нет тела, но я оживаю с ветром. Что это?", options: ["Эхо", "Тень", "Радио"], correct: 0, points: 100 },
    { id: 410, q: "Вы видите лодку, полную людей. Она не тонет, но когда вы смотрите снова, в ней нет ни одного человека. Почему?", options: ["Они утонули", "Все они женаты", "Лодка пустая"], correct: 1, points: 100 },
    { id: 411, q: "У чего есть ключи, но не может открыть замки?", options: ["Пианино", "Карта", "Дом"], correct: 0, points: 100 }
  ]
};

const wheelOutcomes = [
  { text: "+50 очков!", points: 50, type: 'points' },
  { text: "+100 очков!", points: 100, type: 'points' },
  { text: "-30 очков!", points: -30, type: 'points' },
  { text: "Пропуск хода!", points: 0, type: 'skip' },
  { text: "Обмен очками с лидером!", points: 0, type: 'swap' }
];

// ==========================================
// 2. СИНХРОНИЗАЦИЯ С FIREBASE
// ==========================================
let unsubscribeGame = null;
let unsubscribePlayers = null;
let unsubscribeTeams = null;

// Переменные для дедупликации звуков на ПК/телефонах
let prevStatus = null;
let prevActiveEvent = null;
let prevTurn = null;

async function ensureTeamsExist() {
  const defaultTeams = [
    { id: '1', name: 'Желтые', position: 0, score: 0 },
    { id: '2', name: 'Зеленые', position: 0, score: 0 },
    { id: '3', name: 'Синие', position: 0, score: 0 },
    { id: '4', name: 'Красные', position: 0, score: 0 }
  ];

  for (const team of defaultTeams) {
    const teamRef = doc(db, 'teams', team.id);
    const teamSnap = await getDoc(teamRef);
    if (!teamSnap.exists()) await setDoc(teamRef, team);
  }
}

onMounted(async () => {
  await ensureTeamsExist();

  unsubscribeGame = onSnapshot(gameDocRef, (doc) => {
    if (!doc.exists()) return;
    const data = doc.data();

    // --- ЗВУКИ (дедупликация по предыдущим значениям) ---
    if (data.status === 'finished' && prevStatus !== 'finished') {
      // Победу слышат все устройства
      playSound('win');
    }
    if (hostScreen.value === 'bebe') {
      if (data.activeEvent && data.activeEvent !== prevActiveEvent) {
        if (data.activeEvent === 'wheel') playSound('wheel');
        else if (data.activeEvent === 'skip') playSound('skip');
        else playSound('question');
      }
      if (data.status === 'playing' && Number(data.currentTurn) !== prevTurn && prevTurn !== null) {
        playSound('turn');
      }
    }
    prevStatus = data.status || null;
    prevActiveEvent = data.activeEvent || null;
    prevTurn = Number(data.currentTurn) || null;

    // --- ЛОГИКА ЭКРАНОВ ---
    if (data.status === 'finished') {
      hostScreen.value = 'itogi';
      showEvent.value = false;
      activeEvent.value = null;
      gameState.value = 'gameover';
      return;
    }

    if (data.activeEvent) {
      activeEvent.value = data.activeEvent;
      showEvent.value = true;
      if (data.currentQuestion) currentQuestion.value = data.currentQuestion;
    } else {
      activeEvent.value = null;
      showEvent.value = false;
      currentQuestion.value = null;
    }

    if (data.usedQuestionIds) usedQuestionIds.value = data.usedQuestionIds;
    if (data.lastAction) lastAction.value = data.lastAction;
    if (data.lastAnswer !== undefined) lastAnswer.value = data.lastAnswer;

    if (data.status === 'waiting') {
      currentTurn.value = 1;
      if (playerDocId.value) {
        gameState.value = 'welcome';
      } else if (hostScreen.value !== 'bebe') {
        gameState.value = 'settings';
      }
      return;
    }

    if (data.status === 'playing') {
      const serverTurn = Number(data.currentTurn);
      currentTurn.value = serverTurn;

      if (!playerDocId.value) return;

      if (serverTurn === Number(selectedTeam.value)) {
        if (gameState.value === 'wait' || gameState.value === 'welcome') {
          if (!data.activeEvent) gameState.value = 'roll';
        }
      } else {
        if (gameState.value !== 'results' && !data.activeEvent && gameState.value !== 'gameover') {
          gameState.value = 'wait';
        }
      }
    }
  });

  const playersRef = collection(db, 'players');
  unsubscribePlayers = onSnapshot(playersRef, (snapshot) => {
    playersList.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    if (playerDocId.value && !snapshot.metadata.fromCache) {
      const stillExists = playersList.value.some(p => p.id === playerDocId.value);
      if (!stillExists) {
        playerDocId.value = null;
        gameState.value = 'settings';
      }
    }
  });

  const teamsRef = collection(db, 'teams');
  unsubscribeTeams = onSnapshot(teamsRef, (snapshot) => {
    teamsList.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
});

onUnmounted(() => {
  if (unsubscribeGame) unsubscribeGame();
  if (unsubscribePlayers) unsubscribePlayers();
  if (unsubscribeTeams) unsubscribeTeams();
});

// Лёгкий сторожевой таймер: следим только за строкой активных ID, без deep: true
const activeTeamIds = computed(() =>
  [...new Set(playersList.value.map(p => Number(p.teamId)))].sort().join(',')
);

watch(activeTeamIds, (idsStr) => {
  if (hostScreen.value !== 'bebe') return;
  const activeIds = idsStr ? idsStr.split(',').map(Number) : [];
  if (activeIds.length > 0 && !activeIds.includes(Number(currentTurn.value))) {
    setDoc(gameDocRef, { currentTurn: activeIds[0] }, { merge: true });
  }
});

// ==========================================
// 3. ЛОГИКА
// ==========================================
async function startHostGame() {
  try {
    playSound('click');
    getAudioContext(); // «будим» AudioContext по клику

    await ensureTeamsExist();
    const playersRef = collection(db, 'players');
    const snapshot = await getDocs(playersRef);
    const currentPlayers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    playersList.value = currentPlayers;
    const activeIds = [...new Set(currentPlayers.map(p => Number(p.teamId)))].sort();

    if (activeIds.length === 0) {
      alert("Нет подключившихся игроков!");
      return;
    }

    const firstTurn = activeIds[0];
    hostScreen.value = 'bebe';
    currentTurn.value = firstTurn;

    // Сбрасываем дедупликацию, чтобы звуки начались «с чистого листа»
    prevStatus = null;
    prevActiveEvent = null;
    prevTurn = firstTurn;

    await setDoc(gameDocRef, { status: 'playing', currentTurn: firstTurn, usedQuestionIds: [], skipTurnFor: null, lastAction: 'Игра началась!' }, { merge: true });
  } catch (error) {
    console.error("Ошибка при старте игры: ", error);
  }
}

async function resetGame() {
  try {
    playSound('click');
    await clearCollection('players');
    await clearCollection('moves');
    const defaultTeams = [
      { id: '1', name: 'Желтые', position: 0, score: 0 },
      { id: '2', name: 'Зеленые', position: 0, score: 0 },
      { id: '3', name: 'Синие', position: 0, score: 0 },
      { id: '4', name: 'Красные', position: 0, score: 0 }
    ];
    for (const team of defaultTeams) await setDoc(doc(db, 'teams', team.id), team);

    usedQuestionIds.value = [];
    lastAction.value = '';
    await setDoc(gameDocRef, { status: 'waiting', currentTurn: 1, activeEvent: null, currentQuestion: null, usedQuestionIds: [], skipTurnFor: null, lastAction: '' }, { merge: true });

    hostScreen.value = 'vhod';
    showEvent.value = false;
    activeEvent.value = null;
    gameState.value = 'welcome';
    currentQuestion.value = null;
    currentWheelOutcome.value = null;
    playerDocId.value = null;

    prevStatus = null;
    prevActiveEvent = null;
    prevTurn = null;
  } catch (error) {
    console.error("Ошибка при сбросе игры: ", error);
  }
}

async function clearCollection(collectionName) {
  const querySnapshot = await getDocs(collection(db, collectionName));
  const batch = writeBatch(db);
  querySnapshot.forEach((doc) => { batch.delete(doc.ref); });
  await batch.commit();
}

function startItogi() { hostScreen.value = 'itogi'; }

async function startGameMobile() {
  playSound('click');
  if (!playerName.value.trim()) { alert('Введите имя'); return; }
  if (!selectedTeam.value) { alert('Выберите команду'); return; }

  try {
    const docRef = await addDoc(collection(db, 'players'), {
      name: playerName.value,
      teamId: selectedTeam.value,
      joinedAt: new Date(),
      position: 0
    });
    playerDocId.value = docRef.id;
    gameState.value = 'welcome';
  } catch (error) {
    console.error("Ошибка при сохранении игрока: ", error);
  }
}

async function rollDice() {
  if (Number(selectedTeam.value) !== Number(currentTurn.value)) return;

  const gameDoc = await getDoc(gameDocRef);
  if (gameDoc.exists() && gameDoc.data().status === 'finished') {
    hostScreen.value = 'itogi';
    gameState.value = 'gameover';
    return;
  }
  await setDoc(gameDocRef, { lastAnswer: null }, { merge: true });
  playSound('dice');
  isRolling.value = true;
  gameState.value = 'wait';

  const rollInterval = setInterval(() => {
    lastRoll.value = Math.floor(Math.random() * 6) + 1;
  }, 130);

  setTimeout(async () => {
    clearInterval(rollInterval);
    const finalResult = Math.floor(Math.random() * 6) + 1;
    lastRoll.value = finalResult;
    isRolling.value = false;
    playSound('move');

    try {
      await addDoc(collection(db, 'moves'), { playerName: playerName.value, teamId: selectedTeam.value, roll: finalResult, timestamp: new Date() });

      const teamRef = doc(db, 'teams', selectedTeam.value.toString());
      const teamSnap = await getDoc(teamRef);
      const oldPos = teamSnap.exists() ? Number(teamSnap.data().position) : 0;

      await updateDoc(teamRef, { position: increment(finalResult) });

      const newPos = oldPos + finalResult;
      const event = getEventType(newPos);

      if (event) {
        activeEvent.value = event;
        showEvent.value = true;

        if (event === 'wheel') {
          currentWheelOutcome.value = wheelOutcomes[Math.floor(Math.random() * wheelOutcomes.length)];
          gameState.value = 'wheel';
          await setDoc(gameDocRef, { activeEvent: event, currentQuestion: null }, { merge: true });
        } else if (event === 'skip') {
          currentQuestion.value = null;
          gameState.value = 'event';
          await setDoc(gameDocRef, { activeEvent: event, currentQuestion: null, skipTurnFor: selectedTeam.value }, { merge: true });
        } else {
          let qArray = questionBank[event] || questionBank.easy;
          const usedSet = new Set(usedQuestionIds.value);
          let availableQuestions = qArray.filter(q => !usedSet.has(q.id));

          if (availableQuestions.length === 0) {
            const filtered = usedQuestionIds.value.filter(id => !qArray.some(q => q.id === id));
            usedQuestionIds.value = filtered;
            availableQuestions = qArray;
          }

          const selectedQ = availableQuestions[Math.floor(Math.random() * availableQuestions.length)];
          const updatedUsedIds = [...usedQuestionIds.value, selectedQ.id];
          usedQuestionIds.value = updatedUsedIds;
          currentQuestion.value = selectedQ;
          gameState.value = 'event';

          await setDoc(gameDocRef, { activeEvent: event, currentQuestion: selectedQ, usedQuestionIds: updatedUsedIds }, { merge: true });
        }
      } else {
        await passTurn();
      }
    } catch (error) {
      console.error("Ошибка при броске: ", error);
      gameState.value = 'roll';
    }
  }, 1500);
}

async function answerQuestion(selectedIndex) {
  if (gameState.value === 'gameover') return;
  if (!currentQuestion.value) return;

  const isCorrect = selectedIndex === currentQuestion.value.correct;
  playSound(isCorrect ? 'correct' : 'wrong');

  let pointsToAdd = currentQuestion.value.points;

  if (activeEvent.value === 'crisis' && !isCorrect) {
    pointsToAdd = -Math.floor(pointsToAdd / 2);
  } else if (!isCorrect) {
    pointsToAdd = 0;
  }

  // Сохраняем информацию об ответе для отображения
  const answerInfo = {
    question: currentQuestion.value.q,
    options: currentQuestion.value.options,
    correctIndex: currentQuestion.value.correct,
    selectedIndex,
    isCorrect,
    teamId: Number(selectedTeam.value),
    points: pointsToAdd
  };

  try {
    await setDoc(gameDocRef, { lastAnswer: answerInfo }, { merge: true });
    await updateScore(pointsToAdd);
    const gameDoc = await getDoc(gameDocRef);
    if (gameDoc.exists() && gameDoc.data().status === 'finished') {
      hostScreen.value = 'itogi'; showEvent.value = false; activeEvent.value = null; gameState.value = 'gameover'; return;
    }
    await passTurn();
  } catch (error) {
    console.error("Ошибка в answerQuestion: ", error);
  }
}

async function swapScoresWithLeader() {
  const leader = sortedTeams.value[0];
  if (!leader) return;

  const currentTeamId = Number(selectedTeam.value);
  const leaderId = Number(leader.id);

  if (currentTeamId === leaderId) {
    await setDoc(gameDocRef, { lastAction: `🔄 Обмен не удался: команда уже лидер!` }, { merge: true });
    return;
  }

  const currentTeamRef = doc(db, 'teams', currentTeamId.toString());
  const leaderTeamRef = doc(db, 'teams', leaderId.toString());

  const currentTeamSnap = await getDoc(currentTeamRef);
  const leaderTeamSnap = await getDoc(leaderTeamRef);

  if (!currentTeamSnap.exists() || !leaderTeamSnap.exists()) return;

  const currentScore = Number(currentTeamSnap.data().score || 0);
  const leaderScore = Number(leaderTeamSnap.data().score || 0);

  await updateDoc(currentTeamRef, { score: leaderScore });
  await updateDoc(leaderTeamRef, { score: currentScore });

  const currentName = getTeamNameById(currentTeamId);
  const leaderName = getTeamNameById(leaderId);
  await setDoc(gameDocRef, {
    lastAction: `🔄 ${currentName} обменялась очками с лидером (${leaderName})! Теперь у ${currentName}: ${leaderScore}, у ${leaderName}: ${currentScore}`
  }, { merge: true });

  if (leaderScore >= 500 || currentScore >= 500) {
    await setDoc(gameDocRef, { status: 'finished' }, { merge: true });
  }
}

async function spinWheelResult() {
  await setDoc(gameDocRef, { lastAnswer: null }, { merge: true });
  if (!currentWheelOutcome.value) return;
  playSound('wheel');

  try {
    if (currentWheelOutcome.value.type === 'points') {
      await updateScore(currentWheelOutcome.value.points);
    } else if (currentWheelOutcome.value.type === 'skip') {
      await passTurn();
      return;
    } else if (currentWheelOutcome.value.type === 'swap') {
      await swapScoresWithLeader();
    }

    const gameDoc = await getDoc(gameDocRef);
    if (gameDoc.exists() && gameDoc.data().status === 'finished') {
      hostScreen.value = 'itogi'; showEvent.value = false; activeEvent.value = null; gameState.value = 'gameover'; return;
    }
    await passTurn();
  } catch (error) {
    console.error("Ошибка в spinWheelResult: ", error);
  }
}

async function updateScore(points) {
  const teamRef = doc(db, 'teams', selectedTeam.value.toString());
  const teamSnap = await getDoc(teamRef);
  const currentScore = teamSnap.exists() ? Number(teamSnap.data().score || 0) : 0;

  const newScore = currentScore + points;
  await updateDoc(teamRef, { score: newScore });

  if (newScore >= 500) {
    // Звук победы проиграется всем через onSnapshot по статусу 'finished'
    await setDoc(gameDocRef, { status: 'finished' }, { merge: true });
  }
}

async function passTurn() {
  showEvent.value = false;
  activeEvent.value = null;
  currentQuestion.value = null;
  currentWheelOutcome.value = null;

  const gameDoc = await getDoc(gameDocRef);
  if (gameDoc.exists() && gameDoc.data().status === 'finished') {
    hostScreen.value = 'itogi'; gameState.value = 'gameover'; return;
  }

  gameState.value = 'wait';

  const data = gameDoc.data();
  const skipTurnFor = data?.skipTurnFor;

  const { nextTurn, skipped } = getNextTurn(skipTurnFor);
  const nextName = getTeamNameById(nextTurn);

  let actionText = `Ход переходит к ${nextName}`;
  if (skipped) {
    actionText = `❌ Команда ${getTeamNameById(skipTurnFor)} пропустила ход! Теперь ходит ${nextName}.`;
  }

  await setDoc(gameDocRef, {
    currentTurn: nextTurn,
    activeEvent: null,
    currentQuestion: null,
    skipTurnFor: skipped ? null : skipTurnFor,
    lastAction: actionText
  }, { merge: true });

  gameState.value = 'results';
  setTimeout(() => {
    if (gameState.value === 'results') {
      gameState.value = (Number(currentTurn.value) === Number(selectedTeam.value)) ? 'roll' : 'wait';
    }
  }, 3000);
}

async function resolveEvent() {
  await setDoc(gameDocRef, { lastAnswer: null }, { merge: true });
  if (activeEvent.value === 'skip') playSound('skip');
  await passTurn();
}

// Вспомогательные функции
function getTeamColorName(teamId) {
  const id = Number(teamId);
  return ['', 'yellow', 'green', 'blue', 'red'][id] || 'white';
}

function getTeamBgColor(teamId) {
  const id = Number(teamId);
  if (id === 1) return '#FFC800';
  if (id === 2) return '#A9C35E';
  if (id === 3) return '#7BB39B';
  if (id === 4) return '#C23D51';

  const team = teamsList.value.find(t => String(t.id) === String(teamId));
  if (team && team.name) {
    const name = team.name.toLowerCase();
    if (name.includes('желт')) return '#FFC800';
    if (name.includes('зелен')) return '#A9C35E';
    if (name.includes('син')) return '#7BB39B';
    if (name.includes('красн')) return '#C23D51';
  }
  return '#999999';
}

function getEventType(position) {
  const pos = position % 48;
  if (pos === 36) return 'wheel';
  if ([12, 24].includes(pos)) return 'crisis';
  if ([5, 18, 25, 41].includes(pos)) return 'hard';
  if ([4, 9, 13, 21, 27, 33, 39, 42].includes(pos)) return 'medium';
  if ([3, 6, 7, 10, 15, 17, 19, 23, 26, 29, 31, 34, 38, 40, 43, 45].includes(pos)) return 'easy';
  if ([8, 22, 30, 46].includes(pos)) return 'skip';
  return null;
}

function getEventTitle(type) {
  if (type === 'crisis') return 'Кризисный вопрос (Большой)';
  if (type === 'hard') return 'Сложный вопрос';
  if (type === 'medium') return 'Средний вопрос';
  if (type === 'easy') return 'Легкий вопрос';
  if (type === 'skip') return 'Пропуск хода';
  if (type === 'wheel') return 'Колесо фортуны';
  return '';
}
</script>

<template>
  <!-- ЭКРАН ВЕДУЩЕГО (QR) -->
  <div v-if="hostScreen === 'vhod'" class="vhod">
    <div class="plashka">
      <p class="h">Подключение к игре</p>
    </div>
    <div class="qr"><img src="./components/icons/qr.svg" alt="" width="95%" height="95%"></div>
    <button @click="startHostGame()">Начать игру</button>
    <button @click="resetGame()"
      style="background: #C23D51; font-size: 20px; width: 300px; height: 50px; margin-top: 10px;">
      Очистить лобби
    </button>
  </div>

  <!-- ИГРОВОЕ ПОЛЕ -->
  <div v-if="hostScreen === 'bebe'" class="bebe">
    <div class="container-left">
      <button v-if="hostScreen === 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; left: 10px; z-index: 100; background: #3A1D29; color: white; border: none; border-radius: 10px; padding: 10px 15px; font-size: 18px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊 Звук вкл' : '🔇 Звук выкл' }}
</button>
      <div class="pole">
        <div class="top-row">
          <div class="cell corner pole-start">
            <div class="tokens-container">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 0)" :key="'t0-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
          </div>
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 1)" :key="'t1-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 2)" :key="'t2-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 3)" :key="'t3-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 4)" :key="'t4-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-red"><img src="./components/icons/im5.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 5)" :key="'t5-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 6)" :key="'t6-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 7)" :key="'t7-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-gray"><img src="./components/icons/im1.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 8)" :key="'t8-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 9)" :key="'t9-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 10)" :key="'t10-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 11)" :key="'t11-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell corner pole-purple"><img src="./components/icons/im4.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 12)" :key="'t12-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
        </div>

        <div class="middle-section">
          <div class="col left-col">
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 47)" :key="'t47-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-gray"><img src="./components/icons/im1.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 46)" :key="'t46-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 45)" :key="'t45-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 44)" :key="'t44-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 43)" :key="'t43-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 42)" :key="'t42-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-red"><img src="./components/icons/im5.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 41)" :key="'t41-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 40)" :key="'t40-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 39)" :key="'t39-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 38)" :key="'t38-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 37)" :key="'t37-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
          </div>

          <div class="center-area">
            <img class="wheel-img" src="./components/icons/kleso.png" alt="">
          </div>

          <div class="col right-col">
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 13)" :key="'t13-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 14)" :key="'t14-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 15)" :key="'t15-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 16)" :key="'t16-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 17)" :key="'t17-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-red"><img src="./components/icons/im5.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 18)" :key="'t18-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 19)" :key="'t19-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 20)" :key="'t20-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 21)" :key="'t21-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-gray"><img src="./components/icons/im1.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 22)" :key="'t22-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 23)" :key="'t23-' + t.id"
                class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
            </div>
          </div>
        </div>

        <div class="bottom-row">
          <div class="cell corner pole-blue" @click="startItogi()"><img src="./components/icons/im2.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 36)" :key="'t36-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 35)" :key="'t35-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 34)" :key="'t34-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 33)" :key="'t33-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 32)" :key="'t32-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 31)" :key="'t31-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-gray"><img src="./components/icons/im1.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 30)" :key="'t30-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 29)" :key="'t29-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 28)" :key="'t28-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 27)" :key="'t27-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 26)" :key="'t26-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell edge-h pole-red"><img src="./components/icons/im5.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 25)" :key="'t25-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
          <div class="cell corner pole-purple"><img src="./components/icons/im4.png">
            <div v-for="t in teamsList.filter(x => (Number(x.position) % 48) === 24)" :key="'t24-' + t.id"
              class="player-token-inline" :style="{ backgroundColor: getTeamBgColor(t.id) }"></div>
          </div>
        </div>
      </div>
    </div>

    <div class="container-right">
      <div class="pravila" style="height: auto; min-height: 220px; padding: 20px;">
        <div style="font-size: 24px; line-height: 1.4;">
          <div v-for="team in teamsList" :key="team.id"
            style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span :class="getTeamColorName(team.id)">{{ team.name || 'Команда ' + team.id }}</span>
            <span>Очки: {{ team.score || 0 }} </span>
          </div>
        </div>
      </div>

      <div class="vopros"
        style="display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 20px; text-align: center; color: white;">
        <div v-if="activeEvent && activeEvent !== 'skip' && activeEvent !== 'wheel'">
          <h2 style="color: white; font-size: 32px; margin-bottom: 30px; line-height: 1.3;">{{ currentQuestion?.q }}
          </h2>
          <div style="display: flex; flex-direction: column; gap: 10px; width: 100%;">
            <div v-for="(opt, idx) in currentQuestion?.options" :key="idx"
              style="background: rgba(255,255,255,0.1); color: #F5E8B4; padding: 10px 20px; border-radius: 10px; font-size: 24px; text-align: left;">
              {{ idx + 1 }}. {{ opt }}
            </div>
          </div>
        </div>
        <div v-else-if="activeEvent === 'wheel'">
          <div style="font-size: 100px; margin-bottom: 20px;">🎡</div>
          <h2 style="color: white; font-size: 32px;">Колесо фортуны!</h2>
        </div>
        <div v-else-if="activeEvent === 'skip'">
          <div style="font-size: 100px; margin-bottom: 20px;">🚫</div>
          <h2 style="color: white; font-size: 28px; margin-bottom: 10px;">Пропуск хода!</h2>
          <p style="color: #FFC800; font-size: 24px; font-weight: bold;">
            Команда {{ getTeamNameById(currentTurn) }} теряет ход.
          </p>
        </div>
        <div v-else>
          <h2 style="color: white; font-size: 32px; margin-bottom: 20px;">Ожидание броска...</h2>
          <p style="color: #F5E8B4; font-size: 24px;">
            Сейчас ходит: <span :class="getTeamColorName(currentTurn)" style="font-weight: bold;">{{
              getTeamNameById(currentTurn) }}</span>
          </p>
        </div>
      </div>

      <div class="players-panel">
        <h3>Подключились ({{ playersList.length }}):</h3>

        <!-- ВОТ ЭТА ПЛАШКА С ЛОГОМ ДЕЙСТВИЯ -->
        <p v-if="lastAction"
          style="color: #C23D51; font-size: 16px; font-weight: bold; margin: 0 0 10px 0; background: rgba(255,255,255,0.6); padding: 8px; border-radius: 8px;">
          {{ lastAction }}
        </p>

        <div class="players-list">
          <div v-for="player in playersList" :key="player.id" class="player-row">
            <span class="player-name">{{ player.name }}</span>
            <span class="player-team" :class="getTeamColorName(player.teamId)">
              ({{ player.teamId === 1 ? 'Желтые' : player.teamId === 2 ? 'Зеленые' : player.teamId === 3 ? 'Синие' :
              'Красные' }})
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- ИТОГИ -->
  <div v-if="hostScreen === 'itogi'" class="itogi">
    <div class="plashkaa">
      <p class="hh">Итоги</p>
    </div>

    <div class="hernia" v-if="sortedTeams.length >= 3">
      <div class="p-2">
        <span :class="getTeamColorName(sortedTeams[1].id)" style="font-size: 40px; font-weight: 900;">
          {{ getTeamNameById(sortedTeams[1].id) }}
        </span>
        <div class="shapka"></div>
        <div class="p-two">
          <p>{{ sortedTeams[1].score || 0 }}</p>
        </div>
      </div>
      <div class="p-1">
        <span :class="getTeamColorName(sortedTeams[0].id)" style="font-size: 40px; font-weight: 900;">
          {{ getTeamNameById(sortedTeams[0].id) }}
        </span>
        <div class="shapka"></div>
        <div class="p-one">
          <p>{{ sortedTeams[0].score || 0 }}</p>
        </div>
      </div>
      <div class="p-3">
        <span :class="getTeamColorName(sortedTeams[2].id)" style="font-size: 40px; font-weight: 900;">
          {{ getTeamNameById(sortedTeams[2].id) }}
        </span>
        <div class="shapka"></div>
        <div class="p-three">
          <p>{{ sortedTeams[2].score || 0 }}</p>
        </div>
      </div>
    </div>

    <div v-else style="margin-top: 50px; font-size: 30px; color: #3A1D29;">
      <h3>Результаты:</h3>
      <ul>
        <li v-for="team in sortedTeams" :key="team.id" style="margin-bottom: 10px;">
          <span :class="getTeamColorName(team.id)">{{ getTeamNameById(team.id) }}:</span>
          {{ team.score || 0 }} очков
        </li>
      </ul>
    </div>

    <button @click="resetGame()"
      style="margin-top: 40px; padding: 15px 40px; background: #3A1D29; color: white; border: none; border-radius: 20px; cursor: pointer; font-size: 20px; font-weight: bold;">
      Начать заново
    </button>
  </div>

  <!-- МОБИЛЬНЫЕ ЭКРАНЫ -->
  <div class="phone-wrap" v-if="hostScreen !== 'bebe'">
        <div v-if="gameState === 'welcome'" class="phone-screen screen-welcome">
      <div class="phone-top">
        <div class="phone-header">Добро пожаловать!</div>
      </div>

      <div class="phone-body welcome-body">
        <p class="welcome-text">Ожидаем, когда ведущий начнёт игру</p>

        <div class="rules-section">
          <h3>Цель игры:</h3>
          <p>Первой набрать <b>500 очков</b>. КОМАНДЫ ходят по очереди, бросая кубик.</p>

          <h3>Как ходить</h3>
          <p>Когда наступает ваш ход, нажмите «Бросить кубик». Фишка переместится на выпавшее число клеток и сработает событие.</p>

          <h3>Вопросы</h3>
          <p>За правильный ответ команда получает очки. На кризисном вопросе за ошибку очки <b>отнимаются</b>.</p>
        </div>

        <div class="legend-section">
          <h3>🗺️ Легенда клеток</h3>
          <ul>
            <li><span class="legend-dot" style="background:#A9C35E"></span> Зелёная с «?» — лёгкий вопрос (+10 баллов)</li>
            <li><span class="legend-dot" style="background:#FFC800"></span> Жёлтая с «???» — средний вопрос (+30 баллов)</li>
            <li><span class="legend-dot" style="background:#C23D51"></span> Красная с лампочкой — сложный вопрос (+60 баллов)</li>
            <li><span class="legend-dot" style="background:#946365"></span> Кризис — кризисный вопрос (тяжелый) (+100 баллов, ошибка − 50 баллов)</li>
            <li><span class="legend-dot" style="background:#946365"></span> Перечёркнутый человечек — пропуск хода</li>
            <li><span class="legend-dot" style="background:#7BB39B"></span> Колесо фортуны — бонус или штраф</li>
          </ul>
        </div>
      </div>
    </div>

    <div v-if="gameState === 'settings'" class="phone-screen screen-settings">
      <div class="phone-top">
        <div class="phone-header small">Время играть!<br>Но перед началом...</div>
        <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
      </div>
      <div class="phone-body">
        <p class="label">Как Вас называть?</p>
        <input v-model="playerName" type="text" class="phone-input" placeholder="Введите имя..." />
        <p class="label">Выберите команду:</p>
        <div class="team-list">
          <button v-for="team in teams" :key="team.id" class="team-btn"
            :class="[team.class, { active: selectedTeam === team.id }]" @click="selectedTeam = team.id">{{ team.title
            }}</button>
        </div>
        <button class="roll-btn" @click="startGameMobile()">Далее</button>
      </div>
    </div>

    <!-- 3. Ваш бросок -->
     <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
    <div v-if="gameState === 'roll'" class="phone-screen screen-roll">
      <div class="phone-top">
        <div class="phone-header small">Ваш бросок!</div>
      </div>

      <div class="phone-body center">

        <!-- БАННЕР С ТЕКУЩИМ ХОДОМ -->
        <div class="turn-indicator" :class="selectedTeam === currentTurn ? 'my-turn' : 'not-my-turn'">
          <span v-if="selectedTeam === currentTurn">ВАШ ХОД!</span>
          <span v-else>Ходит: {{ getTeamNameById(currentTurn) }}</span>
        </div>

        <div class="dice" :class="{ 'rolling': isRolling }">
          <span>{{ lastRoll || '?' }}</span>
        </div>
        <p class="big-text" style="margin-bottom: 30px;">НАЖМИ НА КНОПКУ!</p>

        <!-- КНОПКА ТЕПЕРЬ ЗДЕСЬ, БЛИЖЕ К КУБИКУ -->
        <button class="phone-action" :class="{ 'pulse-btn': selectedTeam === currentTurn && !isRolling }"
          @click="rollDice()" :disabled="isRolling || selectedTeam !== currentTurn" style="width: 90%;">
          {{ isRolling ? 'Бросаем...' : (selectedTeam === currentTurn ? 'БРОСИТЬ КУБИК' : 'ЖДЕМ СОПЕРНИКОВ...') }}
        </button>
      </div>
    </div>

    <!-- 4. Ожидание хода -->
    <div v-if="gameState === 'wait'" class="phone-screen screen-wait">
      <div class="phone-top">
        <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
        <div class="phone-header small">Ожидание хода...</div>
      </div>
      <div class="phone-body center">

        <!-- БАННЕР И НА ЭКРАНЕ ОЖИДАНИЯ -->
        <div class="turn-indicator" :class="selectedTeam === currentTurn ? 'my-turn' : 'not-my-turn'">
          <span v-if="selectedTeam === currentTurn">ВАШ ХОД!</span>
          <span v-else>Ходит: {{ getTeamNameById(currentTurn) }}</span>
        </div>

        <div class="dice" :class="{ 'rolling': isRolling }">
          <div v-if="lastRoll === 1" class="dot center"></div>
          <div v-if="lastRoll === 2" class="dot top-left"></div>
          <div v-if="lastRoll === 2" class="dot bottom-right"></div>
          <div v-if="lastRoll === 3" class="dot top-left"></div>
          <div v-if="lastRoll === 3" class="dot center"></div>
          <div v-if="lastRoll === 3" class="dot bottom-right"></div>
          <div v-if="lastRoll === 4" class="dot top-left"></div>
          <div v-if="lastRoll === 4" class="dot top-right"></div>
          <div v-if="lastRoll === 4" class="dot bottom-left"></div>
          <div v-if="lastRoll === 4" class="dot bottom-right"></div>
          <div v-if="lastRoll === 5" class="dot top-left"></div>
          <div v-if="lastRoll === 5" class="dot top-right"></div>
          <div v-if="lastRoll === 5" class="dot center"></div>
          <div v-if="lastRoll === 5" class="dot bottom-left"></div>
          <div v-if="lastRoll === 5" class="dot bottom-right"></div>
          <div v-if="lastRoll === 6" class="dot top-left"></div>
          <div v-if="lastRoll === 6" class="dot top-right"></div>
          <div v-if="lastRoll === 6" class="dot middle-left"></div>
          <div v-if="lastRoll === 6" class="dot middle-right"></div>
          <div v-if="lastRoll === 6" class="dot bottom-left"></div>
          <div v-if="lastRoll === 6" class="dot bottom-right"></div>
          <span v-if="lastRoll === 0 || !lastRoll" style="font-size: 40px;">?</span>
        </div>
        <p class="big-text">Ждем...</p>
      </div>
    </div>

    <div v-if="gameState === 'results'" class="phone-screen screen-results">
      <div class="phone-top">
        <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
        <div class="phone-header small">Результаты</div>
      </div>
      <div class="phone-body center result-body">
        <div class="result-box">
          <p class="your-team">Вы выбросили:</p>
          <div class="roll-number">{{ lastRoll }}</div>
          <p class="move-text">Фишка двигается на {{ lastRoll }} клеток!</p>
        </div>
        <p class="wait-text">Ожидайте следующего хода...</p>
      </div>
      <div class="phone-hint"><b>Следите за полем!</b><br>Ведущий уже видит ваш бросок.</div>
    </div>

    <div v-if="gameState === 'event'" class="phone-screen screen-event">
      <div class="phone-top">
        <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
        <div class="phone-header small">Событие!</div>
      </div>
      <div class="phone-body center" style="justify-content: flex-start; padding-top: 40px;">
        <div v-if="activeEvent === 'skip'" style="text-align: center; width: 100%;">
          <div style="font-size: 80px; margin-bottom: 20px;">🚫</div>
          <h2 style="color: #3A1D29; font-size: 28px; margin-bottom: 15px;">Вы пропускаете ход!</h2>
          <p class="wait-text" style="margin-bottom: 40px; font-weight: bold; color: #C23D51;">
            Ваша команда теряет ход. Право хода переходит к соперникам.
          </p>
          <button class="phone-action" @click="resolveEvent()">Понятно</button>
        </div>
        <div v-else-if="currentQuestion" style="width: 100%;">
          <h2 style="color: #3A1D29; text-align: center; margin-bottom: 40px; font-size: 24px; line-height: 1.3;">
            {{ currentQuestion.q }}
          </h2>
          <div style="display: flex; flex-direction: column; gap: 15px; width: 100%;">
            <button v-for="(opt, index) in currentQuestion.options" :key="index" @click="answerQuestion(index)"
              style="width: 100%; padding: 20px; border-radius: 20px; border: 3px solid #3A1D29; background: #F5D6B4; font-size: 20px; font-weight: bold; color: #3A1D29; cursor: pointer; transition: 0.2s;">
              {{ opt }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="gameState === 'wheel'" class="phone-screen screen-event">
      <div class="phone-top">
        <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
        <div class="phone-header small">Колесо фортуны!</div>
      </div>
      <div class="phone-body center">
        <div class="event-icon" style="font-size: 80px; margin-bottom: 20px;">🎡</div>
        <h2 style="color: #3A1D29; text-align: center; margin-bottom: 20px;">
          {{ currentWheelOutcome?.text }}
        </h2>
        <button class="phone-action" @click="spinWheelResult()" style="margin-top: 30px;">
          Применить
        </button>
      </div>
    </div>

    <div v-if="gameState === 'gameover'" class="phone-screen screen-event">
      <div class="phone-top">
        <button v-if="hostScreen !== 'bebe'" @click="isSoundEnabled = !isSoundEnabled"
  style="position: fixed; top: 10px; right: 10px; z-index: 100; background: rgba(58,29,41,0.8); color: white; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; cursor: pointer;">
  {{ isSoundEnabled ? '🔊' : '🔇' }}
</button>
        <div class="phone-header small">Игра окончена!</div>
      </div>
      <div class="phone-body center">
        <div class="event-icon" style="font-size: 80px; margin-bottom: 20px;">🏆</div>
        <h2 style="color: #3A1D29; text-align: center; margin-bottom: 20px;">
          Победитель определён!
        </h2>
        <p class="wait-text" style="margin-bottom: 30px;">
          Одна из команд набрала 500 очков. Посмотрите на экран ведущего, чтобы узнать итоги.
        </p>
      </div>
    </div>
  </div>
</template>

<style>
/* БАЗОВЫЕ */
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0;
  font-family: 'Arial', sans-serif;
  background-color: #5B5578;
}

/* ЭКРАН ВЕДУЩЕГО */
.vhod {
  background-image: url(./components/icons/fon.png);
  background-size: cover;
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 50px;
}

.plashka {
  width: 1300px;
  background-color: #3A1D29;
  height: 130px;
  border-radius: 40px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.h {
  color: white;
  font-size: 100px;
  margin: 0;
}

.qr {
  background-color: #F5D6B4;
  width: 500px;
  height: 480px;
  padding-top: 30px;
  border-radius: 30px;
  margin-top: 20px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.qr img {
  border-radius: 30px;
}

.vhod button {
  width: 430px;
  background-color: #3A1D29;
  height: 70px;
  border-radius: 30px;
  margin-top: 20px;
  color: white;
  font-size: 50px;
  border: none;
  cursor: pointer;
  transition: 0.2s;
}

.vhod button:hover {
  transform: scale(1.05);
}

/* ИГРОВОЕ ПОЛЕ */
.bebe {
  background-color: #A9C35E;
  width: 100vw;
  height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 40px;
  overflow: hidden; /* Скрывает то, что не влезает */
}

.container-left {
  display: flex;
  align-items: center;
  justify-content: center;
}

.pole {
  width: 840px;
  height: 840px;
  background-color: #3A1D29;
  border: 15px solid #3A1D29;
  box-shadow: 20px 4px 10px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px;
  box-sizing: content-box;
  position: relative;
}

.top-row,
.bottom-row {
  display: flex;
  gap: 2px;
  height: 150px;
}

.middle-section {
  display: flex;
  gap: 2px;
  flex: 1;
}

.left-col,
.right-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 150px;
}

.center-area {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.cell {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.corner {
  width: 150px;
  height: 150px;
}

.edge-h {
  flex: 1;
  height: 150px;
}

.edge-v {
  width: 150px;
  flex: 1;
}

.cell img {
  object-fit: contain; /* Сохраняет пропорции */
  pointer-events: none; /* Чтобы иконка не перехватывала клики */
  display: block;
}

.pole-purple {
  background-color: #946365;
}

.pole-white {
  background-color: #F5E8B4;
}

.pole-gray {
  background-color: #946365;
}

.pole-green {
  background-color: #A9C35E;
}

.pole-yelow {
  background-color: #FFC800;
}

.pole-red {
  background-color: #C23D51;
}

.pole-blue {
  background-color: #7BB39B;
}

.pole-start {
  background-color: #A9C35E;
}

/* Колесо */
.wheel-img {
  width: 480px;
  animation: spin 4s linear infinite;
  animation-play-state: paused;
}

.wheel-img:hover {
  animation-play-state: running;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

/* Фишки внутри клеток */
.tokens-container {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-content: center;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  z-index: 20;
}

/* 1. Для больших угловых клеток (150x150) */
.corner img {
  width: 70px;
  height: 70px;
}

/* 2. Для горизонтальных клеток (верхний и нижний ряд) */
.edge-h img {
  width: 35px;   /* Фиксируем ширину */
  height: 35px;  /* Фиксируем высоту */
}

/* 3. Для вертикальных клеток (левая и правая колонки) */
.edge-v img {
  width: 35px;
  height: 35px;
}

.player-token-inline {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid #3A1D29;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
  margin: 1px;
  animation: popIn 0.3s ease;
  z-index: 20;
  background-color: #ccc;
}
/* Экран ожидания с правилами */
.welcome-body {
  justify-content: flex-start;
  overflow-y: auto;
  text-align: left;
  padding-bottom: 10px;
}

.rules-section, .legend-section {
  background: rgba(255, 255, 255, 0.25);
  border-radius: 18px;
  padding: 12px 14px;
  margin-top: 12px;
  width: 100%;
  box-sizing: border-box;
}

.rules-section h3, .legend-section h3 {
  margin: 0 0 6px 0;
  color: #3A1D29;
  font-size: 16px;
}

.rules-section p {
  margin: 0 0 8px 0;
  color: #3A1D29;
  font-size: 13px;
  line-height: 1.35;
}

.legend-section ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.legend-section li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #3A1D29;
  font-size: 13px;
  margin-bottom: 6px;
  line-height: 1.25;
}

.legend-dot {
  width: 25px;
  height: 25px;
  border-radius: 4px;
  border: 1px solid #3A1D29;
  flex-shrink: 0;
}

/* Чтобы на маленьких экранах всё скроллилось */
@media (max-width: 1200px) {
  .welcome-body {
    overflow-y: auto;
  }
}
@keyframes popIn {
  from {
    transform: scale(0);
  }

  to {
    transform: scale(1);
  }
}

/* ПРАВОЕ МЕНЮ */
.container-right {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 20px;
  width: 640px;
}

.pravila {
  width: 100%;
  height: 220px;
  background-color: #3A1D29;
  border-radius: 50px;
  color: white;
  font-size: 30px;
  padding: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pravila pre {
  font-family: 'Arial', sans-serif;
  margin: 0;
}

.vopros {
  width: 100%;
  height: 350px;
  background-color: #3A1D29;
  border-radius: 50px;
}

.players-panel {
  width: 100%;
  height: 150px;
  background-color: #F5E8B4;
  border-radius: 30px;
  padding: 15px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.players-panel h3 {
  margin: 0 0 10px 0;
  font-size: 20px;
  color: #3A1D29;
}

.players-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.player-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(255, 255, 255, 0.4);
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 14px;
}

.player-name {
  font-weight: bold;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-team {
  margin-right: 15px;
  font-weight: bold;
}

.yellow {
  color: #FFC800;
}

.yelow {
  color: #FFC800;
}

/* Оставляем на всякий случай */
.green {
  color: #A9C35E;
}

.blue {
  color: #7BB39B;
}

.red {
  color: #C23D51;
}

/* ИТОГИ */
.itogi {
  width: 100vw;
  height: 100vh;
  background-color: #F5E8B4;
  padding-top: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.plashkaa {
  width: 500px;
  background-color: #3A1D29;
  height: 100px;
  border-radius: 40px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.hh {
  color: white;
  font-size: 80px;
  margin: 0;
}

.hernia {
  display: flex;
  gap: 40px;
  justify-content: center;
  align-items: flex-end;
  margin-top: 90px;
}

.p-1,
.p-2,
.p-3 {
  text-align: center;
  width: 280px;
  background-color: #A9C35E;
  border: 10px solid #4B2D39;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.p-one {
  height: 450px;
}

.p-two {
  height: 300px;
}

.p-three {
  height: 200px;
}

.p-1 span,
.p-2 span,
.p-3 span {
  font-size: 80px;
  font-weight: 900;
  color: #3A1D29;
}

.shapka {
  background-color: #4B2D39;
  width: 100%;
  height: 50px;
  border-radius: 10px 10px 0 0;
}

.p-two p,
.p-one p,
.p-three p {
  font-size: 60px;
  color: #3A1D29;
  background-color: white;
  border: 8px solid #4B2D39;
  width: 120px;
  height: 120px;
  margin: 20px auto;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
}

/* МОБИЛЬНЫЕ ЭКРАНЫ */
.phone-wrap {
  min-height: 100vh;
  background: #5B5578;
  display: flex;
  align-items: center;
  justify-content: center;
}

.phone-screen {
  width: 390px;
  height: 814px;
  border-radius: 40px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  position: relative;
  background-color: #A9C35E;
  background-image: url('./components/icons/ff.png');
  background-size: cover;
  background-repeat: no-repeat;
  box-shadow: 0 30px 80px rgba(0, 0, 0, .4);
}

.phone-top {
  padding: 20px 16px 0;
}

.phone-header {
  background: #3A1D29;
  color: white;
  text-align: center;
  padding: 14px 10px;
  border-radius: 30px;
  font-size: 22px;
  font-weight: 700;
}

.phone-header.small {
  font-size: 18px;
  line-height: 1.2;
}

.phone-body {
  flex: 1;
  padding: 20px 18px;
  display: flex;
  flex-direction: column;
}

.phone-body.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  height: 100%;
}

.phone-hint {
  margin: 0 14px 22px;
  background: #3A1D29;
  color: white;
  border-radius: 20px;
  padding: 12px 14px;
  font-size: 25px;
  line-height: 1.4;
  text-align: center;
}

.welcome-text {
  color: #3A1D29;
  font-size: 18px;
  margin-bottom: 20px;
}

.label {
  color: #3A1D29;
  font-size: 16px;
  font-weight: 700;
  margin: 16px 0 8px;
}

.phone-input {
  width: 100%;
  border: none;
  border-radius: 14px;
  padding: 14px;
  background: #F5D6B4;
  color: #3A1D29;
  font-size: 15px;
  outline: none;
}

.team-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.team-btn {
  width: 100%;
  border: none;
  border-radius: 12px;
  padding: 14px;
  font-size: 17px;
  font-weight: 700;
  color: #3A1D29;
  cursor: pointer;
  transition: .2s;
  opacity: .85;
}

.team-btn.active {
  opacity: 1;
  box-shadow: 0 0 0 3px #3A1D29;
}

.team-yellow {
  background: #FFC800;
}

.team-green {
  background: #6cc75a;
}

.team-blue {
  background: #7BB39B;
}

.team-red {
  background: #C23D51;
  color: #fff;
}

.roll-btn,
.phone-action {
  width: 100%;
  margin-top: 18px;
  background: #3A1D29;
  color: white;
  border: none;
  border-radius: 20px;
  padding: 14px;
  font-size: 17px;
  font-weight: 700;
  cursor: pointer;
}

.dice-placeholder {
  width: 150px;
  height: 150px;
  border-radius: 18px;
  background: #F5D6B4;
  box-shadow: inset 0 0 0 4px #3A1D29;
  margin-bottom: 30px;
}

.big-text {
  color: #3A1D29;
  font-size: 22px;
  font-weight: 900;
}

/* Экран результатов */
.result-body {
  gap: 20px;
  padding-top: 40px;
}

.win-title {
  color: #3A1D29;
  font-size: 22px;
  font-weight: 900;
  margin: 0;
}

.crown {
  font-size: 60px;
  margin: -10px 0;
}

.result-box {
  background: rgba(255, 255, 255, 0.4);
  border-radius: 25px;
  padding: 20px 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 2px solid #3A1D29;
  box-shadow: 0 10px 0 rgba(0, 0, 0, 0.1);
}

.your-team {
  color: #3A1D29;
  font-size: 18px;
  margin: 0;
  font-weight: bold;
}

.roll-number {
  font-size: 80px;
  font-weight: 900;
  color: #3A1D29;
  line-height: 1;
  margin: 10px 0;
}

.move-text {
  color: #3A1D29;
  font-size: 20px;
  font-weight: bold;
  margin: 0;
}

.wait-text {
  color: #3A1D29;
  font-size: 16px;
  margin-top: 20px;
  opacity: 0.7;
  font-style: italic;
}

.cell.has-tokens img {
  display: none;
}

/* Кубик */
.dice {
  width: 120px;
  height: 120px;
  background: #F5D6B4;
  border: 4px solid #3A1D29;
  border-radius: 20px;
  position: relative;
  box-shadow: 0 10px 0 #3A1D29, 0 15px 20px rgba(0, 0, 0, 0.3);
  margin-bottom: 30px;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dot {
  width: 18px;
  height: 18px;
  background-color: #3A1D29;
  border-radius: 50%;
  position: absolute;
}

.dot.center {
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

.dot.top-left {
  top: 15%;
  left: 15%;
}

.dot.top-right {
  top: 15%;
  right: 15%;
}

.dot.middle-left {
  top: 50%;
  left: 15%;
  transform: translateY(-50%);
}

.dot.middle-right {
  top: 50%;
  right: 15%;
  transform: translateY(-50%);
}

.dot.bottom-left {
  bottom: 15%;
  left: 15%;
}

.dot.bottom-right {
  bottom: 15%;
  right: 15%;
}

/* Анимация тряски при броске */
.dice.rolling {
  animation: shake 0.1s infinite;
}

/* Индикатор хода */
.turn-indicator {
  width: 100%;
  padding: 15px;
  border-radius: 20px;
  font-size: 24px;
  font-weight: 900;
  text-align: center;
  margin-bottom: 30px;
  text-transform: uppercase;
  transition: all 0.3s ease;
}

/* Если ход наш - зеленый/яркий */
.my-turn {
  background-color: #FFC800;
  /* Желтый, чтобы привлекал внимание */
  color: #3A1D29;
  box-shadow: 0 4px 15px rgba(255, 200, 0, 0.5);
  transform: scale(1.05);
  animation: pulse-yellow 2s infinite;
}
.my-turn { animation: pulse-yellow 2s 3; }
.pulse-btn { animation: pulse-button 1.5s 3; }
/* Если ход чужой - темный/спокойный */
.not-my-turn {
  background-color: rgba(58, 29, 41, 0.8);
  color: #F5E8B4;
}

/* Анимация пульсации для кнопки */
.pulse-btn {
  animation: pulse-button 1.5s infinite;
  box-shadow: 0 0 0 0 rgba(255, 200, 0, 0.7);
  background-color: #3A1D29;
  /* Цвет кнопки */
  border: 2px solid #FFC800;
  /* Обводка, чтобы выделяться */
}

/* Анимация для баннера "ВАШ ХОД" */
@keyframes pulse-yellow {
  0% {
    transform: scale(1.05);
    box-shadow: 0 0 0 0 rgba(255, 200, 0, 0.7);
  }

  70% {
    transform: scale(1.08);
    box-shadow: 0 0 0 15px rgba(255, 200, 0, 0);
  }

  100% {
    transform: scale(1.05);
    box-shadow: 0 0 0 0 rgba(255, 200, 0, 0);
  }
}

/* Анимация для кнопки "Бросить" */
@keyframes pulse-button {
  0% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(255, 200, 0, 0.7);
  }

  70% {
    transform: scale(1.05);
    box-shadow: 0 0 0 15px rgba(255, 200, 0, 0);
  }

  100% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(255, 200, 0, 0);
  }
}

@keyframes shake {
  0% {
    transform: translate(1px, 1px) rotate(0deg);
  }

  10% {
    transform: translate(-1px, -2px) rotate(-1deg);
  }

  20% {
    transform: translate(-3px, 0px) rotate(1deg);
  }

  30% {
    transform: translate(3px, 2px) rotate(0deg);
  }

  40% {
    transform: translate(1px, -1px) rotate(1deg);
  }

  50% {
    transform: translate(-1px, 2px) rotate(-1deg);
  }

  60% {
    transform: translate(-3px, 1px) rotate(0deg);
  }

  70% {
    transform: translate(3px, 1px) rotate(-1deg);
  }

  80% {
    transform: translate(-1px, -1px) rotate(1deg);
  }

  90% {
    transform: translate(1px, 2px) rotate(0deg);
  }

  100% {
    transform: translate(1px, -2px) rotate(-1deg);
  }
}

/* АДАПТИВНОСТЬ */
@media (max-width: 1200px) {

  .vhod,
  .bebe,
  .itogi {
    display: none !important;
  }

  .phone-wrap {
    background: #5B5578;
    align-items: flex-start;
  }

  .phone-screen {
    width: 100vw;
    height: 100vh;
    border-radius: 0;
    box-shadow: none;
  }

  .phone-hint {
    font-size: 20px;
  }
}

@media (min-width: 1201px) {
  .phone-wrap {
    display: none !important;
  }
}
</style>