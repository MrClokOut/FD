<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { db } from './firebase';
import { doc, onSnapshot, setDoc, addDoc, collection, updateDoc, increment } from 'firebase/firestore';

// ==========================================
// 1. СОСТОЯНИЕ ИГРЫ
// ==========================================
const hostScreen = ref('vhod'); // 'vhod', 'bebe', 'itogi'
const gameState = ref('welcome'); // 'welcome', 'settings', 'roll', 'wait', 'results'

// Ссылка на документ в базе для синхронизации
const gameDocRef = doc(db, 'game', 'status');

const playerName = ref('');
const selectedTeam = ref(null);
const teams = [
  { id: 1, title: '1 команда', color: '#FFC800', class: 'team-yellow' },
  { id: 2, title: '2 команда', color: '#A9C35E', class: 'team-green' },
  { id: 3, title: '3 команда', color: '#7BB39B', class: 'team-blue' },
  { id: 4, title: '4 команда', color: '#C23D51', class: 'team-red' }
];

const playersList = ref([]);
const lastRoll = ref(0); // Результат последнего броска игрока
const movesList = ref([]);
const playerDocId = ref(null);
// ==========================================
// 2. СИНХРОНИЗАЦИЯ С FIREBASE
// ==========================================
let unsubscribe = null;

onMounted(() => {
  // 1. Слушаем статус игры
  unsubscribe = onSnapshot(gameDocRef, (doc) => {
    if (doc.exists()) {
      const data = doc.data();
      if (data.status === 'playing') {
        gameState.value = 'settings';
      }
    }
  });

  // 2. Слушаем список игроков (чтобы показывать на ПК)
  const playersRef = collection(db, 'players');
  onSnapshot(playersRef, (snapshot) => {
    playersList.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });

  const movesRef = collection(db, 'moves');
  onSnapshot(movesRef, (snapshot) => {
    movesList.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
});

onUnmounted(() => {
  if (unsubscribe) unsubscribe();
});

// ==========================================
// 3. ЛОГИКА ЭКРАНОВ
// ==========================================
async function startHostGame() {
  hostScreen.value = 'bebe';
  await setDoc(gameDocRef, { status: 'playing' }, { merge: true });
}

function startItogi() {
  hostScreen.value = 'itogi';
}

async function startGameMobile() {
  if (!playerName.value.trim()) {
    alert('Введите имя');
    return;
  }
  if (!selectedTeam.value) {
    alert('Выберите команду');
    return;
  }

  try {
    // Отправляем данные игрока в коллекцию 'players'
    await addDoc(collection(db, 'players'), {
      name: playerName.value,
      teamId: selectedTeam.value,
      joinedAt: new Date(),
      score: 0,
      position: 0
    });
    playerDocId.value = docRef.id;
    gameState.value = 'roll';

    // Переключаем экран на бросок кубика
  } catch (error) {
    console.error("Ошибка при сохранении игрока: ", error);
    alert("Не удалось подключиться к базе. Проверьте консоль.");
  }
}


async function rollDice() {
  gameState.value = 'wait';
  const diceResult = Math.floor(Math.random() * 6) + 1;
  lastRoll.value = diceResult;

  try {
    // 1. Записываем ход в историю
    await addDoc(collection(db, 'moves'), {
      playerName: playerName.value,
      teamId: selectedTeam.value,
      roll: diceResult,
      timestamp: new Date()
    });

    // 2. Двигаем фишку игрока (обновляем его position)
    if (playerDocId.value) {
      const playerRef = doc(db, 'players', playerDocId.value);
      await updateDoc(playerRef, {
        position: increment(diceResult) // Прибавляем выпавшее число к текущей позиции
      });
    }

    setTimeout(() => {
      gameState.value = 'results';
    }, 2000);

  } catch (error) {
    console.error("Ошибка при броске: ", error);
    gameState.value = 'roll';
  }
}
</script>

<template>
  <!-- ========================================== -->
  <!-- ЭКРАНЫ ВЕДУЩЕГО (Проектор/ПК)              -->
  <!-- ========================================== -->

  <!-- 1. Экран подключения (QR) -->
  <div v-if="hostScreen === 'vhod'" class="vhod">
    <div class="plashka">
      <p class="h">Подключение к игре</p>
    </div>
    <div class="qr">
      <img src="./components/icons/qr.svg" alt="" width="95%" height="95%">
    </div>
    <button @click="startHostGame()">Начать игру</button>
  </div>

  <!-- 2. Игровое поле (Точно как на макете) -->
  <div v-if="hostScreen === 'bebe'" class="bebe">
    <div class="container-left">

      <div class="pole">
        <!-- ВЕРХНИЙ РЯД (13 клеток) -->
        <div class="row top-row">
          <div class="cell corner pole-start"></div>
          <div class="cell h-cell pole-white"></div>
          <div class="cell h-cell pole-white"></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="cell h-cell pole-red"><img src="./components/icons/im5.png" alt=""></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-gray"><img src="./components/icons/im1.png" alt=""></div>
          <div class="cell h-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-white"></div>
          <div class="cell corner pole-purple"><img src="./components/icons/im4.png" alt=""></div>
        </div>

        <!-- ЦЕНТРАЛЬНАЯ ЧАСТЬ (Левая колонка, колесо, правая колонка) -->
        <div class="middle-section">
          <!-- ЛЕВАЯ КОЛОНКА (11 клеток) -->
          <div class="col left-col">
            <div class="cell v-cell pole-white"></div>
            <div class="cell v-cell pole-gray"><img src="./components/icons/im1.png" alt=""></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-white"></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
            <div class="cell v-cell pole-red"><img src="./components/icons/im5.png" alt=""></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-white"></div>
          </div>

          <!-- ЦЕНТР (Колесо) -->
          <div class="center-area">
            <div class="koleso"><img src="./components/icons/kleso.png" alt=""></div>
          </div>

          <!-- ПРАВАЯ КОЛОНКА (11 клеток) -->
          <div class="col right-col">
            <div class="cell v-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
            <div class="cell v-cell pole-white"></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-white"></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-red"><img src="./components/icons/im5.png" alt=""></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
            <div class="cell v-cell pole-white"></div>
            <div class="cell v-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
            <div class="cell v-cell pole-gray"><img src="./components/icons/im1.png" alt=""></div>
            <div class="cell v-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          </div>
        </div>

        <!-- НИЖНИЙ РЯД (13 клеток) -->
        <div class="row bottom-row">
          <div class="cell corner pole-purple"><img src="./components/icons/im4.png" alt=""></div>
          <div class="cell h-cell pole-red"><img src="./components/icons/im5.png" alt=""></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="cell h-cell pole-white"></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-gray"><img src="./components/icons/im1.png" alt=""></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-white"></div>
          <div class="cell h-cell pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="cell h-cell pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="cell h-cell pole-white"></div>
          <!-- Кликабельная синяя клетка -->
          <div class="cell corner pole-blue" @click="startItogi()"><img src="./components/icons/im2.png" alt=""></div>
        </div>
      </div>

    </div>

    <!-- Правое меню -->
    <div class="container-right">
      <div class="pravila">
        <pre>
          Ходит команда: <span class="yelow">Беб</span>
          I место: <span class="yelow">ЖЕЛТЫЕ = 255</span>
          II место: <span class="green">ЗЕЛЕНЫЕ = 157</span>
          III место: <span class="blue">СИНИЕ = 122</span>
          IV место: <span class="red">КРАСНЫЕ = 77</span>
        </pre>
      </div>
      <div class="vopros">Бла</div>

      <!-- НОВЫЙ БЛОК: Список игроков -->
      <div class="players-panel">
        <h3>Подключились ({{ playersList.length }}):</h3>
        <ul>
          <li v-for="player in playersList" :key="player.id">
            {{ player.name }}
            <span v-if="player.teamId === 1" class="yelow">(Желтые)</span>
            <span v-if="player.teamId === 2" class="green">(Зеленые)</span>
            <span v-if="player.teamId === 3" class="blue">(Синие)</span>
            <span v-if="player.teamId === 4" class="red">(Красные)</span>
            <!-- Показываем позицию -->
            <span style="float: right; font-weight: bold;">Клетка: {{ player.position }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 3. Экран итогов -->
  <div v-if="hostScreen === 'itogi'" class="itogi">
    <div class="plashkaa">
      <p class="hh">Итоги</p>
    </div>
    <div class="hernia">
      <div class="p-2">
        <span id="two">бебе</span>
        <div class="shapka"></div>
        <div class="p-two">
          <p>2</p>
        </div>
      </div>
      <div class="p-1">
        <span id="one">бебе</span>
        <div class="shapka"></div>
        <div class="p-one">
          <p>1</p>
        </div>
      </div>
      <div class="p-3">
        <span id="three">бебе</span>
        <div class="shapka"></div>
        <div class="p-three">
          <p>3</p>
        </div>
      </div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- ЭКРАНЫ ИГРОКА (Телефон)                    -->
  <!-- ========================================== -->
  <div class="phone-wrap" v-if="hostScreen !== 'bebe'">

    <!-- 1. Добро пожаловать -->
    <div v-if="gameState === 'welcome'" class="phone-screen screen-welcome">
      <div class="phone-top">
        <div class="phone-header">Добро пожаловать!</div>
      </div>
      <div class="phone-body center">
        <p class="welcome-text">Ожидаем, когда ведущий начнет игру</p>
      </div>
      <div class="phone-hint">
        <b>Подсказка:</b> Придумайте, с кем хотите быть в команде!
      </div>
    </div>

    <!-- 2. Время играть -->
    <div v-if="gameState === 'settings'" class="phone-screen screen-settings">
      <div class="phone-top">
        <div class="phone-header small">Время играть!<br>Но перед началом...</div>
      </div>
      <div class="phone-body">
        <p class="label">Как Вас называть?</p>
        <input v-model="playerName" type="text" class="phone-input" placeholder="Введите имя..." />

        <p class="label">Выберите команду:</p>
        <div class="team-list">
          <button v-for="team in teams" :key="team.id" class="team-btn"
            :class="[team.class, { active: selectedTeam === team.id }]" @click="selectedTeam = team.id">
            {{ team.title }}
          </button>
        </div>
        <button class="roll-btn" @click="startGameMobile()">Далее</button>
      </div>
    </div>

    <!-- 3. Ваш бросок -->
    <div v-if="gameState === 'roll'" class="phone-screen screen-roll">
      <div class="phone-top">
        <div class="phone-header small">Ваш бросок!</div>
      </div>
      <div class="phone-body center">
        <div class="dice-placeholder"></div>
        <p class="big-text">НАЖМИ НА ЭКРАН!</p>
      </div>
      <button class="phone-action sticky-bottom" @click="rollDice()">Бросить</button>
    </div>

    <!-- 4. Ожидание хода -->
    <div v-if="gameState === 'wait'" class="phone-screen screen-wait">
      <div class="phone-top">
        <div class="phone-header small">Ожидание хода...</div>
      </div>
      <div class="phone-body center">
        <div class="dice-placeholder"></div>
        <p class="big-text">Ждем...</p>
      </div>
    </div>

    <!-- 5. Результаты -->
    <div v-if="gameState === 'results'" class="phone-screen screen-results">
      <div class="phone-top">
        <div class="phone-header small">Результаты</div>
      </div>

      <div class="phone-body center result-body">
        <p class="win-title">Команда победителей!</p>

        <div class="crown">👑</div>

        <!-- Блок с результатом броска -->
        <div class="result-box">
          <p class="your-team">Вы выбросили:</p>
          <div class="roll-number">{{ lastRoll }}</div>
          <p class="move-text">Фишка двигается на {{ lastRoll }} клеток!</p>
        </div>

        <p class="wait-text">Ожидайте следующего хода...</p>
      </div>

      <div class="phone-hint">
        <b>Следите за полем!</b><br>Ведущий уже видит ваш бросок.
      </div>
    </div>

  </div>
</template>

<style>
/* =========================================
   БАЗОВЫЕ СТИЛИ
   ========================================= */
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0;
  font-family: 'Arial', sans-serif;
  background-color: #5B5578;
}

/* =========================================
   ЭКРАН ВЕДУЩЕГО (ПК)
   ========================================= */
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

.players-panel {
  width: 100%;
  /* Теперь блок с игроками тоже на всю ширину */
  height: 180px;
  background-color: #F5E8B4;
  border-radius: 30px;
  padding: 15px 20px;
  overflow-y: auto;
  color: #3A1D29;
}

.players-panel h3 {
  margin: 0 0 10px 0;
  font-size: 22px;
}

.players-panel ul {
  list-style: none;
  padding: 0;
  margin: 0;
  font-size: 18px;
}

.players-panel li {
  margin-bottom: 5px;
  font-weight: bold;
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

/* =========================================
   ИГРОВОЕ ПОЛЕ (Точно как на макете)
   ========================================= */
.bebe {
  background-color: #A9C35E;
  width: 100vw;
  height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 40px;
}

.container-left {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Сетка поля */
.pole {
  width: 840px;
  height: 840px;
  background-color: #3A1D29;
  /* Темный фон, создаст сетку между клетками */
  border: 15px solid #3A1D29;
  box-shadow: 20px 4px 10px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  gap: 2px;
  /* Толщина линий сетки */
  padding: 2px;
  box-sizing: content-box;
}

/* Ряды и колонки */
.row {
  display: flex;
  justify-content: space-between;
  gap: 2px;
  height: 150px;
}

.middle-section {
  display: flex;
  justify-content: space-between;
  flex: 1;
  gap: 2px;
}

.col {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 150px;
  gap: 2px;
}

.center-area {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

/* Базовые стили клеток */
.cell {
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #F5E8B4;
}

.corner {
  width: 150px;
  height: 150px;
}

.h-cell {
  flex: 1;
  height: 150px;
}

.v-cell {
  width: 150px;
  flex: 1;
}

/* Иконки в клетках */
.cell img {
  max-width: 60%;
  max-height: 60%;
  object-fit: contain;
}

/* Цвета клеток */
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
.koleso {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
  height: 100%;
}

.koleso img {
  width: 500px;
  /* Идеальный размер для центра */
  max-width: 90%;
  animation: spin 4s linear infinite;
  animation-play-state: paused;
}

.koleso img:hover {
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

/* Правое меню */
.container-right {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 20px;
  /* Уменьшили отступ между блоками */
  width: 640px;
  /* Задали общую ширину для всего правого меню */
}

.pravila {
  width: 100%;
  /* Теперь блок занимает всю ширину контейнера */
  height: 220px;
  /* Чуть уменьшили высоту, чтобы влезло */
  background-color: #3A1D29;
  border-radius: 50px;
  color: white;
  font-size: 30px;
  padding: 20px;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pravila pre {
  font-family: 'Arial', sans-serif;
  margin: 0;
}

.vopros {
  width: 640px;
  height: 400px;
  background-color: #3A1D29;
  border-radius: 50px;
}

/* =========================================
   ЭКРАН ИТОГОВ
   ========================================= */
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
  font-size: 100px;
  color: #3A1D29;
  background-color: white;
  border: 10px solid #4B2D39;
  width: 130px;
  height: 130px;
  margin: 20px auto;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* =========================================
   МОБИЛЬНЫЕ ЭКРАНЫ (Телефон)
   ========================================= */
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
  align-items: center;
  justify-content: center;
  text-align: center;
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

/* Экран результатов игрока */
.screen-results .phone-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 15px;
  /* Добавляем равные отступы между элементами */
}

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

/* Блок с результатом */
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

.your-team-box {
  background: #FFC800;
  color: #3A1D29;
  padding: 10px 40px;
  border-radius: 14px;
  font-weight: 900;
}

/* =========================================
   АДАПТИВНОСТЬ (МЕДИА-ЗАПРОСЫ)
   ========================================= */

/* На телефонах и планшетах показываем только мобильную версию */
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

/* На больших экранах скрываем мобильную версию */
@media (min-width: 1201px) {
  .phone-wrap {
    display: none !important;
  }
}
</style>