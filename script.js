console.log("✅ Главный скрипт загружен!");

// Импорты Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
// Импорт Wavesurfer (новейшая 7 версия)
import WaveSurfer from 'https://unpkg.com/wavesurfer.js@7/dist/wavesurfer.esm.js';

const firebaseConfig = {
  apiKey: "AIzaSyAYKAoxu8EdlzvLI2Ii-u4uElA8bW__wD8",
  authDomain: "beatmaker-portfolio.firebaseapp.com",
  databaseURL: "https://beatmaker-portfolio-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "beatmaker-portfolio",
  storageBucket: "beatmaker-portfolio.firebasestorage.app",
  messagingSenderId: "453757378438",
  appId: "1:453757378438:web:7cf7a97fdcf708ffa31607",
  measurementId: "G-2HV594LPV9"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Элементы
const grid = document.getElementById('beats-grid');
const player = document.getElementById('bottom-player');
const playPauseBtn = document.getElementById('play-pause-btn');
const playPauseIcon = playPauseBtn.querySelector('i');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const volumeSlider = document.getElementById('volume-slider');

const playerCover = document.getElementById('player-cover');
const playerTitle = document.getElementById('player-title');
const playerBpm = document.getElementById('player-bpm');

// Глобальные переменные плеера
let currentPlaylist = []; // Здесь будут храниться все биты по порядку
let currentIndex = -1;    // Индекс текущего играющего трека

// --- ИНИЦИАЛИЗАЦИЯ WAVESURFER ---

// 1. Создаем системный плеер для стриминга (чтобы играло без задержек)
const streamAudio = new Audio();
streamAudio.crossOrigin = "anonymous"; // Обязательно для Cloudinary, иначе заблокирует

const wavesurfer = WaveSurfer.create({
    container: '#waveform-container',
    waveColor: 'rgba(255, 255, 255, 0.2)',
    progressColor: '#7c3aed',
    cursorColor: '#fff',
    barWidth: 2,
    barGap: 2,
    barRadius: 2,
    height: 50,
    normalize: true,
    media: streamAudio // 2. Подключаем наш стриминговый плеер
});

// --- ЗАГРУЗКА БИТОВ ИЗ БАЗЫ ---
async function loadBeats() {
    grid.innerHTML = '<p style="text-align:center; width:100%; color:#aaa;">Загрузка битов...</p>';
    
    try {
        const snapshot = await getDocs(collection(db, "beats"));
        let beatsArray = [];
        
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.isPinned === undefined) data.isPinned = false;
            if (data.pinOrder === undefined) data.pinOrder = 0;
            beatsArray.push({ id: docSnap.id, data: data });
        });

        // Сортируем так же, как в админке
        beatsArray.sort((a, b) => {
            if (a.data.isPinned && b.data.isPinned) return a.data.pinOrder - b.data.pinOrder;
            if (a.data.isPinned) return -1;
            if (b.data.isPinned) return 1;
            return b.data.createdAt.toMillis() - a.data.createdAt.toMillis();
        });

        // СОХРАНЯЕМ В ПЛЕЙЛИСТ!
        currentPlaylist = beatsArray;

        grid.innerHTML = ''; 
        
        beatsArray.forEach((beatItem, index) => {
            const beat = beatItem.data;
            
            const card = document.createElement('div');
            card.className = 'beat-card';
            const pinBadge = beat.isPinned ? `<i class="fas fa-thumbtack" style="color: var(--accent-color); position: absolute; top: -10px; right: -10px; background: #000; padding: 5px; border-radius: 50%;"></i>` : '';
            
            card.innerHTML = `
                <div style="position: relative;">
                    ${pinBadge}
                    <img src="${beat.cover}" class="beat-cover" alt="${beat.title}">
                </div>
                <div class="beat-info">
                    <h3>${beat.title}</h3>
                    <p style="color: #aaa; font-size: 0.9em;">${beat.bpm}</p>
                </div>
                <button class="play-btn" data-index="${index}">
                    <i class="fas fa-play"></i>
                </button>
            `;
            grid.appendChild(card);
        });

        // Вешаем клики на кнопки play в карточках
        document.querySelectorAll('.play-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetIndex = parseInt(e.currentTarget.dataset.index);
                playTrack(targetIndex);
            });
        });

    } catch (error) {
        console.error("❌ Ошибка при скачивании битов: ", error);
        grid.innerHTML = '<p style="color:red;">Не удалось загрузить биты.</p>';
    }
}

// --- ФУНКЦИИ ПЛЕЕРА ---

function playTrack(index) {
    // 🔥 ПРИНУДИТЕЛЬНО БУДИМ ЗВУК ПРЯМО ВО ВРЕМЯ КЛИКА (чтобы браузер не ругался)
    if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
    initAudioReactivity(); // Запускаем движок здесь

    if (currentIndex !== index) {
        if (wavesurfer.isPlaying()) {
            wavesurfer.pause();
        }

        currentIndex = index;
        const track = currentPlaylist[index].data;

        playerTitle.innerText = track.title;
        playerBpm.innerText = track.bpm;
        playerCover.src = track.cover;

        // Показываем плеер
        player.classList.remove('hidden');

        // 2. Включаем крутящийся спиннер (загрузку) в нижнем плеере
        playPauseIcon.className = 'fas fa-spinner fa-spin';
        // И сразу обновляем иконки на карточках битов
        updateCardIcons(); 

        // Оптимизация Cloudinary
        let optimizedAudioUrl = track.audio;
        if (optimizedAudioUrl.includes('/upload/')) {
            optimizedAudioUrl = optimizedAudioUrl.replace('/upload/', '/upload/q_auto,f_mp3/');
        }

        // Инициализируем реакцию фона на звук (если еще не включена)
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
        initAudioReactivity();

        // 3. Просто даем команду загрузить. 
        // Мы БОЛЬШЕ НЕ пишем streamAudio.play() здесь. Мы ждем события 'ready'.
        wavesurfer.load(optimizedAudioUrl);

    } else {
        // Если нажали на ТОТ ЖЕ самый трек - просто ставим паузу или продолжаем
        wavesurfer.playPause();
    }
}

// Вспомогательная функция: меняет иконки Play/Pause/Loading на самих карточках битов
function updateCardIcons() {
    document.querySelectorAll('.play-btn').forEach((btn) => {
        const index = parseInt(btn.dataset.index);
        const icon = btn.querySelector('i');
        
        if (index === currentIndex) {
            // Если это трек, который мы сейчас слушаем (или грузим)
            if (playPauseIcon.classList.contains('fa-spinner')) {
                icon.className = 'fas fa-spinner fa-spin'; // Значок загрузки
            } else if (wavesurfer.isPlaying()) {
                icon.className = 'fas fa-pause'; // Значок паузы
            } else {
                icon.className = 'fas fa-play'; // Значок плей
            }
        } else {
            // Все остальные треки в списке должны показывать обычный Play
            icon.className = 'fas fa-play';
        }
    });
}

// Кнопка Следующий трек
function playNext() {
    if (currentIndex < currentPlaylist.length - 1) {
        playTrack(currentIndex + 1);
    } else {
        playTrack(0);
    }
}

// Кнопка Предыдущий трек
function playPrev() {
    if (currentIndex > 0) {
        playTrack(currentIndex - 1);
    } else {
        playTrack(currentPlaylist.length - 1);
    }
}

// --- СОБЫТИЯ WAVESURFER ---

// Как только браузер скачал достаточно данных и нарисовал волну:
wavesurfer.on('ready', () => {
    wavesurfer.play(); // Безопасно запускаем музыку
});

// Когда трек РЕАЛЬНО начал играть:
wavesurfer.on('play', () => {
    playPauseIcon.className = 'fas fa-pause';
    updateCardIcons(); // Синхронизируем карточки
});

// Когда трек встал на паузу:
wavesurfer.on('pause', () => {
    playPauseIcon.className = 'fas fa-play';
    updateCardIcons(); // Синхронизируем карточки
});

// Когда трек закончился:
wavesurfer.on('finish', () => {
    playNext();
});

// --- ПРИВЯЗКА КНОПОК ПЛЕЕРА ---

playPauseBtn.addEventListener('click', () => {
    // 🔥 Будим и здесь при клике на паузу/плей
    if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
    wavesurfer.playPause();
});
nextBtn.addEventListener('click', playNext);
prevBtn.addEventListener('click', playPrev);

// --- ИСПРАВЛЕННАЯ ГРОМКОСТЬ ---
volumeSlider.addEventListener('input', (e) => {
    const vol = Number(e.target.value);
    
    if (gainNode) {
        // Управляем реальной громкостью через Web Audio (теперь это будет работать!)
        gainNode.gain.value = vol; 
    }
    
    streamAudio.volume = vol; // Для страховки
    wavesurfer.setVolume(vol); // Для страховки
});

// Запускаем отрисовку страницы!
loadBeats();

// --- ИСПРАВЛЕННАЯ ГРОМКОСТЬ ---
volumeSlider.addEventListener('input', (e) => {
    const vol = Number(e.target.value);
    streamAudio.volume = vol; // Управляем реальным невидимым плеером
    wavesurfer.setVolume(vol); // И синхронизируем с визуальной волной
});

// --- ФИКС ДЛЯ СПЯЩИХ ВКЛАДОК БРАУЗЕРА ---
// Когда возвращаемся на вкладку с сайтом, принудительно "будим" аудио-движок
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
});

// Дополнительный предохранитель: будим движок прямо перед нажатием Play
wavesurfer.on('play', () => {
    if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
    playPauseIcon.className = 'fas fa-pause';
    updateCardIcons(); 
});

// --- АУДИО-РЕАКТИВНЫЙ ФОН 3.0 ---
const liquidBg = document.getElementById('liquid-bg');
// ДОБАВИЛИ gainNode в список переменных
let audioContext, analyser, dataArray, source, gainNode; 
let isAudioReactivityInitialized = false;

// 🔥 ТВОЯ ПАНЕЛЬ УПРАВЛЕНИЯ 🔥
// Настраивай всё здесь. Значения можно менять!
const AUDIO_CONFIG = {
    // smoothing (0 до 0.99): сглаживание внутри самого анализатора
    hardwareSmoothing: 0.2,

    // 🎛 ГЛОБАЛЬНЫЕ НАСТРОЙКИ ВИЗУАЛА (Меняй цифры здесь)
    global: {
        brightness: 0.2,  // 1.0 = стандарт. 0.5 = в два раза тусклее. 1.5 = очень яркие.
        saturation: 2,  // 1.0 = стандарт. 0 = черно-белые. 2.0 = кислотные, очень сочные цвета.
        size: 1.5         // 1.0 = стандарт. 0.5 = маленькие кружки. 1.5 = гигантские на весь экран.
    },
    
    // Группы частот (твои 6 типов)
    bands: [
        // attack: как быстро реагирует (выше = резче, 0.5 - мгновенно, 0.05 - плавно)
        // release: как быстро затухает (выше = резче возвращается назад)
        // threshold: минимальная громкость в диапазоне (от 0 до 255), чтобы началась реакция
        // multiplier: искусственно умножает громкость (если частота звучит тихо)
        { id: 1, minHz: 30,   maxHz: 60,   attack: 0.3, release: 0.1, threshold: 230, multiplier: 1.5, speedMult: 30 },
        { id: 2, minHz: 80,   maxHz: 140,  attack: 0.4, release: 0.2, threshold: 250,  multiplier: 2, speedMult: 20 },
        { id: 3, minHz: 250,  maxHz: 500, attack: 0.5, release: 0.3,  threshold: 120,  multiplier: 1.3, speedMult: 20 },
        { id: 4, minHz: 1500, maxHz: 3000, attack: 0.6, release: 0.4, threshold: 140,  multiplier: 1.6, speedMult: 40 },
        { id: 5, minHz: 3500, maxHz: 6000, attack: 1, release: 0.5,  threshold: 110,  multiplier: 1.6, speedMult: 50 },
        { id: 6, minHz: 7000, maxHz: 12000,attack: 1, release: 0.6,  threshold: 150,  multiplier: 2.7, speedMult: 60 }
    ]
};

// Применяем глобальные настройки сразу при загрузке скрипта
liquidBg.style.setProperty('--global-brightness', AUDIO_CONFIG.global.brightness);
liquidBg.style.setProperty('--global-saturation', AUDIO_CONFIG.global.saturation);
liquidBg.style.setProperty('--global-size', AUDIO_CONFIG.global.size);

// Здесь мы храним ТЕКУЩЕЕ визуальное значение для плавности (Lerp)
const currentVisualLevels = [0, 0, 0, 0, 0, 0];

function initAudioReactivity() {
    if (isAudioReactivityInitialized) return;
    
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioContext.createAnalyser();
    gainNode = audioContext.createGain(); // 🔥 Создаем регулятор громкости для Web Audio
    
    analyser.fftSize = 2048; 
    analyser.smoothingTimeConstant = AUDIO_CONFIG.hardwareSmoothing;

    source = audioContext.createMediaElementSource(streamAudio);
    
    // 🔥 ПРАВИЛЬНАЯ МАРШРУТИЗАЦИЯ ЗВУКА:
    // Аудиофайл -> Анализатор (для бликов) -> Узел громкости -> Твои динамики
    source.connect(analyser);
    analyser.connect(gainNode);
    gainNode.connect(audioContext.destination);

    dataArray = new Uint8Array(analyser.frequencyBinCount);
    
    const hzPerBin = audioContext.sampleRate / analyser.fftSize;
    AUDIO_CONFIG.bands.forEach(band => {
        band.minIndex = Math.floor(band.minHz / hzPerBin);
        band.maxIndex = Math.ceil(band.maxHz / hzPerBin);
    });

    // Сразу применяем значение со слайдера громкости при запуске
    gainNode.gain.value = Number(volumeSlider.value);

    isAudioReactivityInitialized = true;
    renderAudioVisuals();
}

function getBandVolume(minIndex, maxIndex, threshold, multiplier) {
    let sum = 0;
    let count = maxIndex - minIndex + 1;
    for (let i = minIndex; i <= maxIndex; i++) {
        sum += dataArray[i];
    }
    let avg = sum / count;
    
    // Отрезаем тихий шум
    if (avg < threshold) avg = 0; 
    else avg = avg - threshold; // Считаем только то, что выше порога

    // Нормализуем в диапазон от 0 до 1 и применяем множитель
    let normalized = (avg / (255 - threshold)) * multiplier;
    return Math.min(normalized, 1); // Не даем значению превысить 1
}

function updateAnimationSpeed(bandId, targetSpeed) {
    document.querySelectorAll(`.band-${bandId}`).forEach(el => {
        el.getAnimations().forEach(anim => {
            let currentRate = anim.playbackRate;
            anim.playbackRate = currentRate + (targetSpeed - currentRate) * 0.1;
        });
    });
}

function renderAudioVisuals() {
    requestAnimationFrame(renderAudioVisuals);

    if (!wavesurfer.isPlaying()) {
        for(let i=0; i<6; i++) {
            currentVisualLevels[i] += (0 - currentVisualLevels[i]) * 0.05;
            liquidBg.style.setProperty(`--b${i+1}-lvl`, currentVisualLevels[i]);
            updateAnimationSpeed(i+1, 1);
        }
        return;
    }

    analyser.getByteFrequencyData(dataArray);

    AUDIO_CONFIG.bands.forEach((band, index) => {
        let rawLevel = getBandVolume(band.minIndex, band.maxIndex, band.threshold, band.multiplier);
        
        let lerpSpeed = rawLevel > currentVisualLevels[index] ? band.attack : band.release;
        
        // ПРЕДОХРАНИТЕЛЬ: Скорость сглаживания не может быть больше 1.0 (1.0 = мгновенно)
        lerpSpeed = Math.min(lerpSpeed, 1.0);
        
        currentVisualLevels[index] += (rawLevel - currentVisualLevels[index]) * lerpSpeed;

        liquidBg.style.setProperty(`--b${band.id}-lvl`, currentVisualLevels[index].toString());
        
        let speed = 1 + (currentVisualLevels[index] * (band.speedMult - 1));
        updateAnimationSpeed(band.id, speed);
    });
}

// --- ЗАЩИТА ОТ ЗАСЫПАНИЯ ПК И ОБРЫВОВ СЕТИ ---

// Если невидимый плеер словил ошибку (например, сеть отвалилась в спящем режиме)
streamAudio.addEventListener('error', (e) => {
    console.warn("Сетевой сбой или ПК уснул. Восстанавливаю соединение...");
    
    // Если мы слушали какой-то трек, заставляем его загрузиться заново
    if (currentIndex !== -1) {
        const track = currentPlaylist[currentIndex].data;
        let optimizedAudioUrl = track.audio;
        if (optimizedAudioUrl.includes('/upload/')) {
            optimizedAudioUrl = optimizedAudioUrl.replace('/upload/', '/upload/q_auto,f_mp3/');
        }
        
        // Перезаряжаем "пушку"
        streamAudio.load(); 
        wavesurfer.load(optimizedAudioUrl);
    }
});

// Если браузер заморозил скачивание (stalled)
streamAudio.addEventListener('stalled', () => {
    console.warn("Браузер приостановил скачивание трека (вероятно, фоновая вкладка).");
    if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
});

// --- ЛОГИКА ДЕБАГ-МЕНЮ ---
document.getElementById('toggle-blur').addEventListener('change', (e) => {
    if(e.target.checked) liquidBg.classList.remove('no-blur');
    else liquidBg.classList.add('no-blur');
});

document.querySelectorAll('.toggle-band').forEach(checkbox => {
    checkbox.addEventListener('change', (e) => {
        const targetClass = e.target.dataset.target;
        document.querySelectorAll(targetClass).forEach(el => {
            el.style.display = e.target.checked ? 'block' : 'none';
        });
    });
});

// --- ГОРЯЧИЕ КЛАВИШИ (Shift + G для вызова дебаг-меню) ---
document.addEventListener('keydown', (e) => {
    // Проверяем, зажат ли Shift и нажата ли клавиша G (KeyG работает независимо от языка раскладки)
    if (e.shiftKey && e.code === 'KeyG') {
        e.preventDefault(); // Блокируем стандартные действия браузера
        
        const debugMenu = document.getElementById('debug-menu');
        // Переключаем видимость меню
        if (debugMenu.style.display === 'none') {
            debugMenu.style.display = 'flex';
        } else {
            debugMenu.style.display = 'none';
        }
    }
});