<script setup>
import qr from 'src/components/icons/qr.svg'
  function startGame() {
    document.getElementById('one').style.display = 'none';
    document.getElementById('two').style.display = 'flex';
  }

  function startItogi() {
    document.getElementById('two').style.display = 'none';
    document.getElementById('three').style.display = 'block';
  }


  import { ref } from 'vue'

// какие экраны открыты
const screen = ref('welcome')

function startGameT1() {
  document.getElementById('welcome').style.display = 'none';
    document.getElementById('settings').style.display = 'block';
}
// данные игрока
const playerName = ref('')
const selectedTeam = ref(null)

const teams = [
  { id: 1, title: '1 команда', color: '#FFC800', class: 'team-yellow' },
  { id: 2, title: '2 команда', color: '#A9C35E', class: 'team-green' },
  { id: 3, title: '3 команда', color: '#7BB39B', class: 'team-blue' },
  { id: 4, title: '4 команда', color: '#C23D51', class: 'team-red' }
]


function startGameMobile() {

  if (!playerName.value.trim()) {
    alert('Введите имя команды')
    return
  }
  if (!selectedTeam.value) {
    alert('Выберите команду')
    return
  }
  document.getElementById('roll').style.display = 'block';
  document.getElementById('settings').style.display = 'none';
}

function rollDice() {
  document.getElementById('roll').style.display = 'none';
  document.getElementById('wait').style.display = 'block';
  // имитация броска / ожидания хода
  setTimeout(() => {
    document.getElementById('wait').style.display = 'none';
    document.getElementById('results').style.display = 'block';
  }, 3000)
}

function playAgain() {
  screen.value = 'welcome'
  playerName.value = ''
  selectedTeam.value = null
}
</script>

<template>
<div class="bebe" id="two">
      <div class="container-left">
      <div class="pole">
        <div class="one">
          <div class="pppole pole-start"></div>
          <div class="ppole pole-white"></div>
          <div class="ppole pole-white"></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppole pole-red"><img src="./components/icons/im5.png" alt=""></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-gray"><img src="./components/icons/im1.png" alt=""></div>
          <div class="ppole pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-white"></div>
          <div class="pppole pole-purple"><img src="./components/icons/im4.png" alt=""></div>
        </div>
        
        <div class="two">
          <div class="up">
          <div class="ppolee pole-white"></div>
          <div class="ppolee pole-gray"><img src="./components/icons/im1.png" alt=""></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-white"></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppolee pole-red"><img src="./components/icons/im5.png" alt=""></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-white"></div>
          </div>

          <div class="koleso"><img src="./components/icons/kleso.png" alt=""></div>

          <div class="down">
            <div class="ppolee pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppolee pole-white"></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-white"></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-red"><img src="./components/icons/im5.png" alt=""></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppolee pole-white"></div>
          <div class="ppolee pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppolee pole-gray"><img src="./components/icons/im1.png" alt=""></div>
          <div class="ppolee pole-green"><img src="./components/icons/im.png" alt=""></div>
          </div>
          
        </div>

        <div class="three">
          <div class="pppole pole-purple"><img src="./components/icons/im4.png" alt=""></div>
          <div class="ppole pole-red"><img src="./components/icons/im5.png" alt=""></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppole pole-white"></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-gray"><img src="./components/icons/im1.png" alt=""></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-white"></div>
          <div class="ppole pole-yelow"><img src="./components/icons/im3.png" alt=""></div>
          <div class="ppole pole-green"><img src="./components/icons/im.png" alt=""></div>
          <div class="ppole pole-white"></div>
          <div class="pppole pole-blue"><img src="./components/icons/im2.png" alt="" @click="startItogi()"></div>
        </div>
      </div>
    </div>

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
      <div class="vopros"></div>
    </div> 
  </div>



  <div class="vhod" id="one">
    <div class="plashka">
      <p class="h">Подключение к игре</p>
    </div>
    <div class="qr">
      <img src="/src/components/icons/qr.svg" alt="">
    </div>
    <button @click="startGame()">Начать игру</button>
  </div>

  <div class="itogi" id="three">
    <div class="plashkaa">
      <p class="hh">Итоги</p>
    </div>

    <div class="hernia">
      <div class="p-2">
        <span id="two">бебе</span>
        <div class="shapka"></div>
        <div class="p-two"><p>2</p></div>
      </div>
      <div class="p-1">
        <span id="one">бебе</span>
        <div class="shapka"></div>
        <div class="p-one"><p>1</p></div>
      </div>
      <div class="p-3">
        <span id="three">бебе</span>
        <div class="shapka"></div>
        <div class="p-three"><p>3</p></div>
      </div>

    </div>
  </div>


  <div class="phone-wrap">

    <!-- 1. Добро пожаловать -->
    <div id="welcome" class="phone-screen screen-welcome">
      <div class="phone-top">
        <div class="phone-header">Добро пожаловать!</div>
      </div>

      <div class="phone-body center">
        <p class="welcome-text">Ожидаем, когда ведущий начнет игру</p>
      </div>

      <div class="phone-hint" @click="startGameT1()">
        <b>Подсказка:</b> Придумайте, с кем хотите быть в команде!
      </div>
    </div>

    <!-- 2. Время играть -->
    <div id="settings" class="phone-screen screen-settings">
      <div class="phone-top">
        <div class="phone-header small">Время играть!<br>Но перед началом...</div>
      </div>

      <div class="phone-body">
        <p class="label">Как Вас называть?</p>
        <input
          v-model="playerName"
          type="text"
          class="phone-input"
          placeholder="Введите имя так-то так-то..."
        />

        <p class="label">Выберите команду:</p>
        <div class="team-list">
          <button
            v-for="team in teams"
            :key="team.id"
            class="team-btn"
            :class="[team.class, { active: selectedTeam === team.id }]"
            @click="selectedTeam = team.id"
          >
            {{ team.title }}
          </button>
        </div>

        <button class="roll-btn" @click="startGameMobile()">Далее</button>
      </div>
    </div>

    <!-- 3. Ваш бросок -->
    <div id="roll" class="phone-screen screen-roll">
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
    <div id="wait" class="phone-screen screen-wait">
      <div class="phone-top">
        <div class="phone-header small">Ожидание хода...</div>
      </div>

      <div class="phone-body center">
        <div class="dice-placeholder"></div>
        <p class="big-text">Ждем...</p>
      </div>
    </div>

    <!-- 5. Результаты -->
    <div id="results" class="phone-screen screen-results">
      <div class="phone-top">
        <div class="phone-header small">Результаты</div>
      </div>

      <div class="phone-body center">
        <p class="win-title">Команда победителей!</p>
        <div class="crown">👑</div>
        <div class="prize">Третья</div>

        <p class="your-team">Вы в команде:</p>
        <div class="your-team-box">Первая</div>
      </div>

      <div class="phone-hint">
        <b>Любой результат отличный, вы молодцы!</b><br>
        Спасибо за участие в игре!
      </div>

      
    </div>

  </div>
</template>

<style>
/* ===== базовое ===== */
.roll-btn {
  width: 400px;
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

.phone-wrap {
  min-height: 98vh;
  background: #5B5578;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Arial', sans-serif;
  display: none;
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
  box-shadow: 0 30px 80px rgba(0,0,0,.4);
}

/* верхняя панель */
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
  position: relative;
}

.phone-body.center {
  align-items: center;
  justify-content: center;
  text-align: center;
}

/* нижняя подсказка */
.phone-hint {
  margin: 0 14px 22px;
  background: #3A1D29;
  color: white;
  border-radius: 20px;
  padding: 12px 14px;
  font-size: 30px;
  line-height: 1.4;
}

.phone-hint b {
  font-weight: bold;
}

/* ===== 1 ===== */
.screen-welcome .welcome-text {
  color: #3A1D29;
  font-size: 18px;
  margin-bottom: 20px;
  
}
/* ===== 2 ===== */
.screen-settings {
  display: none;
}
.screen-settings .label {
  color: #3A1D29;
  font-size: 16px;
  font-weight: 700;
  margin: 16px 0 8px;
  
}

.phone-input {
  width: 100%;
  box-sizing: border-box;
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
  width: 400px;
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
  width: 400px;

}

.team-yellow { background: #FFC800; }
.team-green  { background: #6cc75a; }
.team-blue   { background: #7BB39B; }
.team-red    { background: #C23D51; color: #fff; }

.phone-action {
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

.phone-action.sticky-bottom {
  margin: 0 14px 22px;
}

/* ===== 3-4 ===== */
.screen-roll {
  display: none;
}
.screen-wait {
  display: none;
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

/* ===== 5 ===== */
.screen-results {
  display: none;
}
.win-title {
  color: #3A1D29;
  font-size: 20px;
  font-weight: 900;
  margin-bottom: 12px;
}

.crown {
  font-size: 44px;
  margin-bottom: 6px;
}

.prize {
  background: #7BB39B;
  color: #3A1D29;
  padding: 10px 30px;
  border-radius: 14px;
  font-weight: 900;
  margin-bottom: 26px;
}

.your-team {
  color: #3A1D29;
  font-size: 16px;
  margin-bottom: 8px;
}

.your-team-box {
  background: #FFC800;
  color: #3A1D29;
  padding: 10px 40px;
  border-radius: 14px;
  font-weight: 900;
}

/* ===== медиа запрос под телефон ===== */
@media (max-width: 480px) {
  .itogi {
    display: none;
  }
  .vhod {
    display: none;
  }
  .bebe {
    display: none;
  }
  .roll-btn {
  width: 400px;
  }
  
  
  .phone-wrap {
    background: #5B5578;
    align-items: flex-start;
    display: block;
  }

  .phone-screen {
    width: 96.59vw;
    height: 98vh;
    border-radius: 0;
    box-shadow: none;
  }

  .phone-header {
    font-size: 20px;
  }

  .phone-header.small {
    font-size: 16px;
  }

  .phone-body {
    padding: 16px 14px;
  }

  .phone-hint {
    font-size: 25px;
  }

  .team-btn {
    width: 400px;
    font-size: 16px;
    padding: 13px;
  }

  .phone-action {
    font-size: 16px;
  }
  
}

/* планшет / узкий десктоп */
@media (max-width: 900px) and (min-width: 481px) {
  .phone-screen {
    width: 430px;
    height: 880px;
    display: block;
  }
  .itogi {
    display: none;
  }
  .vhod {
    display: none;
  }
  .bebe {
    display: none;
  }
}










.p-1 span, .p-2 span, .p-3 span {
  font-size: 80px;
  font-weight: 900;
  color: #3A1D29;
}
.p-1, .p-2, .p-3 {
  text-align: center;

}

.p-two p, .p-one p, .p-three p {
  font-size: 100px;
  color: #3A1D29;
  background-color: white;
  border: 10px solid #4B2D39;
  width: 130px;
  width: 130px;
  margin: auto;
  margin-top: 30px;
  border-radius: 100%;
}


.shapka {
  background-color: #4B2D39;
  width: 300px;
  height: 50px;
  border-radius: 10px 10px 0 0;
}
.p-three {
  height: 200px;
}
.p-one {
  height: 450px;
}
.p-two {
  height: 300px;
}
.p-two, .p-one, .p-three {
  width: 280px;
  background-color: #A9C35E;
  border: 10px solid #4B2D39;
  text-align: center;
  justify-content: center;
}
.hernia {
  display: flex;
  gap: 40px;
  justify-content: center;
  align-items: flex-end;
  margin-top: 90px;
}

.hh {
  color: white;
  font-size: 80px;
}

.plashkaa {
  width: 500px;
  background-color: #3A1D29;
  margin: auto;
  height: 100px;
  border-radius: 40px;
  text-align: center;
}
.itogi {
  width: 100%;
  height: 895px;
  background-color: #F5E8B4;
  margin: 0;
  margin-top: 0px;
  padding-top: 4px;
  display: none;
}
/* */
.vhod {
  background-image: url(./components/icons/fon.png);
  width: 100%;
  height: 895px;
  justify-content: center;
  text-align: center;
  padding-top: 4px;
  
}

.plashka {
  width: 1300px;
  background-color: #3A1D29;
  margin: auto;
  height: 130px;
  border-radius: 40px;
}
button {
  width: 430px;
  background-color: #3A1D29;
  margin: auto;
  height: 70px;
  border-radius: 30px;
  margin-top: 20px;
  color: white;
  font-size: 50px;
  border: 0px;
}
.h {
  color: white;
  font-size: 100px;
}

.qr {
  background-color: #F5D6B4;
  width: 500px;
  height: 480px;
  padding-top: 30px;
  margin: auto;
  border-radius: 30px;
  margin-top: 20px;
}
.qr img {
  border-radius: 30px;
}
/*  */

.bebe {
  background-color: #A9C35E;
  width: auto;
  height: 890px;
  display: flex;
  margin: auto;
  padding: 10px 150px 0 150px;
  gap: 40px;
  display: none;
}

.pole {
  border: 15px solid #3A1D29;
  width: 840px;
  height: 840px;
  background-color: #3A1D29;
  box-shadow: 20px 4px 10px rgba(0,0,0,0.3);
  display: flex;
}
.pravila {
  width: 640px;
  height: 250px;
  background-color: #3A1D29;
  margin-bottom: 50px;
  border-radius: 50px;
}
.vopros {
  width: 640px;
  height: 570px;
  background-color: #3A1D29;
  border-radius: 50px;
}

/* Отдельные поля */
.ppole {
  width: 150px;
  height: 47px;
  border: 1px solid black;
}
.pppole {
  width: 150px;
  height: 150px;
  border: 1px solid black;
}
.up {
  display: flex;
}
.down {
  display: flex;
}
.ppolee {
  height: 150px;
  width: 47px;
  border: 1px solid black;
}
.koleso img {
  width: 95%;
  margin: 11px;
  /* анимка запускается но на паузе стоит просто */
  animation: spin 4s linear infinite;
  animation-play-state: paused;
}

.koleso img:hover {
  /*вращение при наведении */
  animation-play-state: running;
}
/*потом хочу запихнуть эту анимку в кнопку или тип того*/
@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
.yelow {
  color: #fec700;
}
.red {
  color: #c74646;
}
.blue {
  color: #5779c2;
}
.green {
  color: #A9C35E;
}

.pravila {
  color: white;
  font-size: 30px;
  padding-top: 10px;
  text-align: left;
}
/* цвета и иконки*/
.pole-purple {
  background-color: #946365;
  text-align: center;
}
.pole-purple img{
  margin-top: 25px;
}


.pole-white {
  background-color: #F5E8B4;
  text-align: center;
}
.pole-gray {
  background-color: #946365;
  text-align: center;
}
.pole-gray img{
  width: 45px;
  margin-top: 0px;
}

.pole-green {
  background-color: #A9C35E;
  text-align: center;
}
.pole-green img{
  width: 20px;
  margin-top: 5px;
}


.pole-yelow {
  background-color: #FFC800;
  text-align: center;
}
.pole-yelow img{
  width: 40px;
  margin-top: 3px;
}


.pole-red {
  background-color: #C23D51;
  text-align: center;
}
.pole-red img{
  width: 40px;
  margin-top: 5px;
}


.pole-blue {
  background-color: #7BB39B;
  text-align: center;
}
.pole-blue img{
  margin-top: 25px;
}

.pole-start {
  background-color: #A9C35E;
  text-align: center;
}
/*иконки (горизонтальные ячейки)*/

.two .pole-gray img{
  width: 45px;
  margin-top: 55px;
}
.two .pole-green img{
  width: 20px;
  margin-top: 55px;
}
.two .pole-yelow img{
  width: 40px;
  margin-top: 55px;
}
.two .pole-red img{
  width: 40px;
  margin-top: 55px;
}




</style>