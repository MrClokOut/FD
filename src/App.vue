<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { db } from './firebase';
import { doc, onSnapshot, setDoc, addDoc, collection, updateDoc, increment } from 'firebase/firestore';

// ==========================================
// 1. СОСТОЯНИЕ ИГРЫ
// ==========================================
const hostScreen = ref('vhod');
const gameState = ref('welcome');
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
const teamsList = ref([]);
const lastRoll = ref(0);
const playerDocId = ref(null);

// ==========================================
// 2. СИНХРОНИЗАЦИЯ С FIREBASE
// ==========================================
let unsubscribeGame = null;
let unsubscribePlayers = null;
let unsubscribeTeams = null;

onMounted(() => {
  unsubscribeGame = onSnapshot(gameDocRef, (doc) => {
    if (doc.exists()) {
      const data = doc.data();
      if (data.status === 'playing') {
        gameState.value = 'settings';
      }
    }
  });

  const playersRef = collection(db, 'players');
  unsubscribePlayers = onSnapshot(playersRef, (snapshot) => {
    playersList.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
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

// ==========================================
// 3. ЛОГИКА
// ==========================================
async function startHostGame() {
  hostScreen.value = 'bebe';
  await setDoc(gameDocRef, { status: 'playing' }, { merge: true });
}

function startItogi() {
  hostScreen.value = 'itogi';
}

async function startGameMobile() {
  if (!playerName.value.trim()) { alert('Введите имя'); return; }
  if (!selectedTeam.value) { alert('Выберите команду'); return; }

  try {
    const docRef = await addDoc(collection(db, 'players'), {
      name: playerName.value,
      teamId: selectedTeam.value,
      joinedAt: new Date(),
      score: 0,
      position: 0
    });
    playerDocId.value = docRef.id;
    gameState.value = 'roll';
  } catch (error) {
    console.error("Ошибка при сохранении игрока: ", error);
  }
}

async function rollDice() {
  gameState.value = 'wait';
  const diceResult = Math.floor(Math.random() * 6) + 1;
  lastRoll.value = diceResult;

  try {
    await addDoc(collection(db, 'moves'), {
      playerName: playerName.value,
      teamId: selectedTeam.value,
      roll: diceResult,
      timestamp: new Date()
    });

    const teamRef = doc(db, 'teams', selectedTeam.value.toString());
    await updateDoc(teamRef, {
      position: increment(diceResult)
    });

    setTimeout(() => {
      gameState.value = 'results';
    }, 2000);

  } catch (error) {
    console.error("Ошибка при броске: ", error);
    gameState.value = 'roll';
  }
}

// Цвета для фишек
function getTeamColorName(teamId) {
  const id = Number(teamId);
  if (id === 1) return 'yellow';
  if (id === 2) return 'green';
  if (id === 3) return 'blue';
  if (id === 4) return 'red';
  return 'white';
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
  </div>

  <!-- ИГРОВОЕ ПОЛЕ -->
  <div v-if="hostScreen === 'bebe'" class="bebe">
    <div class="container-left">

      <div class="pole">
        <!-- ВЕРХНИЙ РЯД (13 клеток) -->
        <div class="top-row">
          <!-- 0 -->
          <div class="cell corner pole-start">
  <div v-for="t in teamsList.filter(x => Number(x.position) === 0)" :key="'t0-'+t.id" class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
</div>
          <!-- 1 -->
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 1)" :key="'t1-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 2 -->
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 2)" :key="'t2-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 3 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 3)" :key="'t3-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 4 -->
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 4)" :key="'t4-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 5 -->
          <div class="cell edge-h pole-red"><img src="./components/icons/im5.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 5)" :key="'t5-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 6 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 6)" :key="'t6-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 7 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 7)" :key="'t7-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 8 -->
          <div class="cell edge-h pole-gray"><img src="./components/icons/im1.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 8)" :key="'t8-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 9 -->
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 9)" :key="'t9-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 10 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 10)" :key="'t10-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 11 -->
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 11)" :key="'t11-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 12 -->
          <div class="cell corner pole-purple"><img src="./components/icons/im4.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 12)" :key="'t12-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
        </div>

        <!-- ЦЕНТРАЛЬНАЯ ЧАСТЬ -->
        <div class="middle-section">
          <!-- ЛЕВАЯ КОЛОНКА (снизу вверх: 47-37) -->
          <div class="col left-col">
            <!-- 47 -->
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 47)" :key="'t47-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 46 -->
            <div class="cell edge-v pole-gray"><img src="./components/icons/im1.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 46)" :key="'t46-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 45 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 45)" :key="'t45-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 44 -->
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 44)" :key="'t44-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 43 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 43)" :key="'t43-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 42 -->
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 42)" :key="'t42-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 41 -->
            <div class="cell edge-v pole-red"><img src="./components/icons/im5.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 41)" :key="'t41-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 40 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 40)" :key="'t40-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 39 -->
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 39)" :key="'t39-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 38 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 38)" :key="'t38-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 37 -->
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 37)" :key="'t37-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
          </div>

          <!-- КОЛЕСО -->
          <div class="center-area">
            <img class="wheel-img" src="./components/icons/kleso.png" alt="">
          </div>

          <!-- ПРАВАЯ КОЛОНКА (сверху вниз: 13-23) -->
          <div class="col right-col">
            <!-- 13 -->
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 13)" :key="'t13-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 14 -->
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 14)" :key="'t14-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 15 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 15)" :key="'t15-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 16 -->
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 16)" :key="'t16-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 17 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 17)" :key="'t17-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 18 -->
            <div class="cell edge-v pole-red"><img src="./components/icons/im5.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 18)" :key="'t18-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 19 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 19)" :key="'t19-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 20 -->
            <div class="cell edge-v pole-white">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 20)" :key="'t20-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 21 -->
            <div class="cell edge-v pole-yelow"><img src="./components/icons/im3.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 21)" :key="'t21-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 22 -->
            <div class="cell edge-v pole-gray"><img src="./components/icons/im1.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 22)" :key="'t22-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
            <!-- 23 -->
            <div class="cell edge-v pole-green"><img src="./components/icons/im.png">
              <div v-for="t in teamsList.filter(x => Number(x.position) === 23)" :key="'t23-' + t.id"
                class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
            </div>
          </div>
        </div>

        <!-- НИЖНИЙ РЯД (13 клеток) -->
        <div class="bottom-row">
          <!-- 24 -->
          <div class="cell corner pole-purple"><img src="./components/icons/im4.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 24)" :key="'t24-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 25 -->
          <div class="cell edge-h pole-red"><img src="./components/icons/im5.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 25)" :key="'t25-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 26 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 26)" :key="'t26-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 27 -->
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 27)" :key="'t27-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 28 -->
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 28)" :key="'t28-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 29 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 29)" :key="'t29-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 30 -->
          <div class="cell edge-h pole-gray"><img src="./components/icons/im1.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 30)" :key="'t30-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 31 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 31)" :key="'t31-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 32 -->
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 32)" :key="'t32-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 33 -->
          <div class="cell edge-h pole-yelow"><img src="./components/icons/im3.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 33)" :key="'t33-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 34 -->
          <div class="cell edge-h pole-green"><img src="./components/icons/im.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 34)" :key="'t34-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 35 -->
          <div class="cell edge-h pole-white">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 35)" :key="'t35-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
          <!-- 36 -->
          <div class="cell corner pole-blue" @click="startItogi()"><img src="./components/icons/im2.png">
            <div v-for="t in teamsList.filter(x => Number(x.position) === 36)" :key="'t36-' + t.id"
              class="player-token-inline" :class="'token-' + getTeamColorName(t.id)"></div>
          </div>
        </div>
      </div>

    </div>

    <!-- ПРАВОЕ МЕНЮ -->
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

      <!-- Список команд/игроков -->
      <div class="players-panel">
        <h3>Подключились ({{ playersList.length }}):</h3>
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
    <div class="hernia">
      <div class="p-2"><span>2</span>
        <div class="shapka"></div>
        <div class="p-two">
          <p>2</p>
        </div>
      </div>
      <div class="p-1"><span>1</span>
        <div class="shapka"></div>
        <div class="p-one">
          <p>1</p>
        </div>
      </div>
      <div class="p-3"><span>3</span>
        <div class="shapka"></div>
        <div class="p-three">
          <p>3</p>
        </div>
      </div>
    </div>
  </div>

  <!-- МОБИЛЬНЫЕ ЭКРАНЫ -->
  <div class="phone-wrap" v-if="hostScreen !== 'bebe'">
    <!-- 1 -->
    <div v-if="gameState === 'welcome'" class="phone-screen screen-welcome">
      <div class="phone-top">
        <div class="phone-header">Добро пожаловать!</div>
      </div>
      <div class="phone-body center">
        <p class="welcome-text">Ожидаем, когда ведущий начнет игру</p>
      </div>
      <div class="phone-hint"><b>Подсказка:</b> Придумайте, с кем хотите быть в команде!</div>
    </div>
    <!-- 2 -->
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
            :class="[team.class, { active: selectedTeam === team.id }]" @click="selectedTeam = team.id">{{ team.title
            }}</button>
        </div>
        <button class="roll-btn" @click="startGameMobile()">Далее</button>
      </div>
    </div>
    <!-- 3 -->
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
    <!-- 4 -->
    <div v-if="gameState === 'wait'" class="phone-screen screen-wait">
      <div class="phone-top">
        <div class="phone-header small">Ожидание хода...</div>
      </div>
      <div class="phone-body center">
        <div class="dice-placeholder"></div>
        <p class="big-text">Ждем...</p>
      </div>
    </div>
    <!-- 5 -->
    <div v-if="gameState === 'results'" class="phone-screen screen-results">
      <div class="phone-top">
        <div class="phone-header small">Результаты</div>
      </div>
      <div class="phone-body center result-body">
        <p class="win-title">Команда победителей!</p>
        <div class="crown">👑</div>
        <div class="result-box">
          <p class="your-team">Вы выбросили:</p>
          <div class="roll-number">{{ lastRoll }}</div>
          <p class="move-text">Фишка двигается на {{ lastRoll }} клеток!</p>
        </div>
        <p class="wait-text">Ожидайте следующего хода...</p>
      </div>
      <div class="phone-hint"><b>Следите за полем!</b><br>Ведущий уже видит ваш бросок.</div>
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
  overflow: hidden;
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

/* Сетка */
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

/* Клетки */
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
  max-width: 60%;
  max-height: 60%;
  object-fit: contain;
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
.player-token-inline {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 3px solid #3A1D29;
  box-shadow: 0 2px 5px rgba(0,0,0,0.5);
  /* Убираем абсолютное позиционирование, ставим просто в поток флексбокса */
  position: relative; 
  z-index: 10;
  animation: popIn 0.3s ease;
}

@keyframes popIn {
  from { transform: scale(0); }
  to { transform: scale(1); }
}

.token-yellow {
  background-color: #FFC800;
}

.token-green {
  background-color: #A9C35E;
}

.token-blue {
  background-color: #7BB39B;
}

.token-red {
  background-color: #C23D51;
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

/* Список игроков */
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

/* Цвета текста */
.yelow {
  color: #FFC800;
}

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