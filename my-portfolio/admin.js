import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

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
const auth = getAuth(app);

const loginSection = document.getElementById('login-section');
const dashboardSection = document.getElementById('dashboard-section');
const loginForm = document.getElementById('login-form');
const logoutBtn = document.getElementById('logout-btn');
const addBeatForm = document.getElementById('add-beat-form');
const adminBeatsList = document.getElementById('admin-beats-list');

// --- АВТОРИЗАЦИЯ ---
onAuthStateChanged(auth, (user) => {
    if (user) {
        loginSection.style.display = 'none';
        dashboardSection.style.display = 'block';
        loadAdminBeats(); 
    } else {
        loginSection.style.display = 'block';
        dashboardSection.style.display = 'none';
    }
});

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const errorMsg = document.getElementById('login-error');
    try {
        await signInWithEmailAndPassword(auth, email, password);
        errorMsg.style.display = 'none';
        loginForm.reset();
    } catch (error) {
        errorMsg.style.display = 'block';
    }
});

logoutBtn.addEventListener('click', () => signOut(auth));

// --- ДОБАВЛЕНИЕ БИТА ---
addBeatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const beatData = {
        title: document.getElementById('title').value,
        bpm: document.getElementById('bpm').value,
        cover: document.getElementById('coverUrl').value,
        audio: document.getElementById('audioUrl').value,
        createdAt: new Date(),
        isPinned: false, 
        pinOrder: 0      
    };
    try {
        await addDoc(collection(db, "beats"), beatData);
        addBeatForm.reset();
        loadAdminBeats(); 
    } catch (error) {
        console.error("Ошибка при добавлении: ", error);
    }
});

// --- ЗАГРУЗКА И ВЫВОД СПИСКА БИТОВ ---
async function loadAdminBeats() {
    adminBeatsList.innerHTML = '<p style="color:#aaa;">Обновление списка...</p>';
    try {
        const snapshot = await getDocs(collection(db, "beats"));
        let beatsArray = [];
        
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.isPinned === undefined) data.isPinned = false;
            if (data.pinOrder === undefined) data.pinOrder = 0;
            beatsArray.push({ id: docSnap.id, data: data });
        });

        beatsArray.sort((a, b) => {
            if (a.data.isPinned && b.data.isPinned) return a.data.pinOrder - b.data.pinOrder;
            if (a.data.isPinned) return -1;
            if (b.data.isPinned) return 1;
            return b.data.createdAt.toMillis() - a.data.createdAt.toMillis();
        });

        const pinnedBeats = beatsArray.filter(b => b.data.isPinned);
        adminBeatsList.innerHTML = ''; 

        beatsArray.forEach((beatItem) => {
            const beat = beatItem.data;
            const id = beatItem.id;
            
            const pinnedIndex = beat.isPinned ? pinnedBeats.findIndex(b => b.id === id) : -1;
            const isFirstPinned = pinnedIndex === 0;
            const isLastPinned = pinnedIndex === pinnedBeats.length - 1;

            // Форматируем дату Firebase в красивый читаемый вид
            const dateObj = beat.createdAt.toDate();
            const formattedDate = dateObj.toLocaleDateString('ru-RU') + ' в ' + dateObj.toLocaleTimeString('ru-RU', {hour: '2-digit', minute:'2-digit'});

            const item = document.createElement('div');
            item.className = 'admin-beat-item';
            
            const sortButtons = beat.isPinned ? `
                <div class="sort-controls">
                    <button class="btn move-btn" data-id="${id}" data-dir="-1" ${isFirstPinned ? 'disabled' : ''}><i class="fas fa-chevron-up"></i></button>
                    <button class="btn move-btn" data-id="${id}" data-dir="1" ${isLastPinned ? 'disabled' : ''}><i class="fas fa-chevron-down"></i></button>
                </div>
            ` : '';

            // Теперь верстка делится на "Верхнюю строку" (как было) и "Скрытую панель"
            item.innerHTML = `
                <div class="beat-header-row">
                    <div class="admin-beat-info">
                        <img src="${beat.cover}" class="admin-beat-cover">
                        <div>
                            <strong>${beat.title}</strong>
                            <div style="color:#aaa; font-size: 0.8em;">${beat.bpm}</div>
                        </div>
                    </div>
                    <div class="admin-actions">
                        <button class="btn pin-btn ${beat.isPinned ? 'pinned' : ''}" data-id="${id}" data-pinned="${beat.isPinned}" title="Закрепить"><i class="fas fa-thumbtack"></i></button>
                        ${sortButtons}
                        <button class="btn edit-btn" data-id="${id}" title="Редактировать"><i class="fas fa-pen"></i></button>
                        <button class="btn btn-danger delete-btn" data-id="${id}" style="height: 100%;"><i class="fas fa-trash"></i></button>
                    </div>
                </div>

                <div class="edit-panel" id="edit-panel-${id}">
                    <i class="fas fa-times close-edit" data-id="${id}" title="Отменить"></i>
                    <h4 style="margin-bottom: 10px; color: var(--accent-color);">Редактировать трек</h4>
                    <p style="color: #888; font-size: 0.85em; margin-bottom: 15px;">Добавлен: ${formattedDate}</p>
                    
                    <div class="form-group"><input type="text" id="edit-title-${id}" value="${beat.title}" placeholder="Название"></div>
                    <div class="form-group"><input type="text" id="edit-bpm-${id}" value="${beat.bpm}" placeholder="BPM"></div>
                    <div class="form-group"><input type="url" id="edit-cover-${id}" value="${beat.cover}" placeholder="Ссылка на обложку"></div>
                    <div class="form-group"><input type="url" id="edit-audio-${id}" value="${beat.audio}" placeholder="Ссылка на аудио"></div>
                    
                    <button class="btn save-edit-btn" data-id="${id}" style="width: 100%; background: #10b981;">Сохранить изменения</button>
                </div>
            `;
            adminBeatsList.appendChild(item);
        });

        // --- ЛОГИКА УДАЛЕНИЯ, ЗАКРЕПА И ПЕРЕМЕЩЕНИЯ (осталась без изменений) ---
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if(confirm("Удалить этот бит?")) {
                    await deleteDoc(doc(db, "beats", e.currentTarget.dataset.id));
                    loadAdminBeats(); 
                }
            });
        });

        document.querySelectorAll('.pin-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                const isCurrentlyPinned = e.currentTarget.dataset.pinned === 'true';
                const maxOrder = pinnedBeats.length > 0 ? Math.max(...pinnedBeats.map(b => b.data.pinOrder)) : 0;
                
                await updateDoc(doc(db, "beats", id), {
                    isPinned: !isCurrentlyPinned,
                    pinOrder: !isCurrentlyPinned ? maxOrder + 1 : 0
                });
                loadAdminBeats();
            });
        });

        document.querySelectorAll('.move-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                const dir = parseInt(e.currentTarget.dataset.dir);
                const currentIndex = pinnedBeats.findIndex(b => b.id === id);
                const targetIndex = currentIndex + dir;

                if(targetIndex >= 0 && targetIndex < pinnedBeats.length) {
                    const currentBeat = pinnedBeats[currentIndex];
                    const targetBeat = pinnedBeats[targetIndex];
                    await updateDoc(doc(db, "beats", currentBeat.id), { pinOrder: targetBeat.data.pinOrder });
                    await updateDoc(doc(db, "beats", targetBeat.id), { pinOrder: currentBeat.data.pinOrder });
                    loadAdminBeats();
                }
            });
        });

        // --- НОВАЯ ЛОГИКА: РЕДАКТИРОВАНИЕ ---
        
        // 1. Открыть/Закрыть панель по клику на ручку
        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                document.getElementById(`edit-panel-${id}`).classList.toggle('active');
            });
        });

        // 2. Закрыть по клику на крестик
        document.querySelectorAll('.close-edit').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                document.getElementById(`edit-panel-${id}`).classList.remove('active');
            });
        });

        // 3. Сохранить изменения в базу
        document.querySelectorAll('.save-edit-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                const newTitle = document.getElementById(`edit-title-${id}`).value;
                const newBpm = document.getElementById(`edit-bpm-${id}`).value;
                const newCover = document.getElementById(`edit-cover-${id}`).value;
                const newAudio = document.getElementById(`edit-audio-${id}`).value;

                // Визуальный отклик на кнопке
                e.currentTarget.innerText = 'Сохранение...';

                try {
                    await updateDoc(doc(db, "beats", id), {
                        title: newTitle,
                        bpm: newBpm,
                        cover: newCover,
                        audio: newAudio
                    });
                    // Перезагружаем список, чтобы увидеть правки
                    loadAdminBeats(); 
                } catch (error) {
                    console.error("Ошибка обновления: ", error);
                    alert("Не удалось сохранить изменения.");
                    e.currentTarget.innerText = 'Сохранить изменения';
                }
            });
        });

    } catch (error) {
        console.error("Ошибка: ", error);
        adminBeatsList.innerHTML = '<p style="color:red;">Ошибка загрузки</p>';
    }
}