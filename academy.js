// academy.js

const GAME_COST = 50;
const BASE_REWARD = 10;
const TIME_PER_QUESTION = 12; // Un peu plus de temps car API

// DÉFINITION DES GÉNÉRATIONS (ID DE DÉBUT ET DE FIN)
const GEN_RANGES = {
    '1': { min: 1, max: 151 },
    '2': { min: 152, max: 251 },
    '3': { min: 252, max: 386 },
    '4': { min: 387, max: 493 },
    '5': { min: 494, max: 649 },
    '6': { min: 650, max: 721 },
    '7': { min: 722, max: 809 },
    '8': { min: 810, max: 905 },
    '9': { min: 906, max: 1025 },
    'all': { min: 1, max: 1025 }
};

let currentStreak = 0;
let bestStreak = 0;
let score = 0;
let money = 500;
let isGameActive = false;
let currentRange = GEN_RANGES['1']; // Par défaut
let timerInterval;
let timeLeft;
let correctAnswerId = 0;

// --- FONCTIONS API ---

// Récupère les données d'un Pokémon (Nom FR + Image)
async function fetchPokemonData(id) {
    try {
        // 1. On fetch les infos d'espèce pour le nom FR
        const speciesRes = await fetch(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
        const speciesData = await speciesRes.json();
        
        // Trouver le nom français
        const nameEntry = speciesData.names.find(n => n.language.name === 'fr');
        const nameFR = nameEntry ? nameEntry.name : speciesData.name; // Fallback anglais

        // 2. Image (GitHub Raw est plus rapide)
        const imageUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

        return { id: id, name: nameFR, image: imageUrl };
    } catch (e) {
        console.error("Erreur fetch", e);
        return { id: id, name: "Pokémon " + id, image: "" };
    }
}

// --- LOGIQUE DU JEU ---

function startGame() {
    // 1. Vérif Argent
    money = parseInt(localStorage.getItem('userMoney')) || 500;
    if (money < GAME_COST) {
        alert(`Pas assez de crédits ! Il faut ${GAME_COST}©.`);
        return;
    }

    // 2. Récupérer la génération choisie
    const select = document.getElementById('gen-select');
    const genKey = select.value;
    currentRange = GEN_RANGES[genKey];

    // 3. Paiement
    money -= GAME_COST;
    localStorage.setItem('userMoney', money);
    syncMain(money);

    // 4. Init Interface
    currentStreak = 0;
    score = 0;
    isGameActive = true;
    updateSidebarUI();
    document.getElementById('gen-select').disabled = true; // Bloquer le changement pendant le jeu

    // Changement d'écran
    document.getElementById('intro-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.remove('hidden');
    document.getElementById('btn-start').disabled = true;

    // Lancer
    prepareNextQuestion();
}

async function prepareNextQuestion() {
    if (!isGameActive) return;

    // Reset UI
    document.getElementById('feedback-overlay').classList.add('hidden');
    document.getElementById('pokemon-image-container').classList.add('silhouette');
    document.getElementById('loading-spinner').classList.remove('hidden');
    
    // Reset Boutons
    const btns = document.querySelectorAll('.answer-btn');
    btns.forEach(btn => {
        btn.className = 'answer-btn';
        btn.disabled = true;
        btn.innerText = "...";
        btn.onclick = null;
    });

    // 1. Choisir l'ID correct
    const rangeSize = currentRange.max - currentRange.min + 1;
    const randomOffset = Math.floor(Math.random() * rangeSize);
    correctAnswerId = currentRange.min + randomOffset;

    // 2. Choisir 3 leurres (IDs différents)
    let optionIds = [correctAnswerId];
    while (optionIds.length < 4) {
        const decoyOffset = Math.floor(Math.random() * rangeSize);
        const decoyId = currentRange.min + decoyOffset;
        if (!optionIds.includes(decoyId)) {
            optionIds.push(decoyId);
        }
    }

    // Mélanger les positions
    optionIds.sort(() => Math.random() - 0.5);

    // 3. Récupérer les données (Noms FR) pour les 4
    // On utilise Promise.all pour charger les 4 en parallèle (rapide)
    try {
        const promises = optionIds.map(id => fetchPokemonData(id));
        const results = await Promise.all(promises);

        // 4. Afficher les données
        const correctPokemon = results.find(p => p.id === correctAnswerId);
        
        // Image
        const img = document.getElementById('quiz-img');
        img.src = correctPokemon.image;
        
        // Attendre chargement image
        img.onload = () => {
            if(!isGameActive) return;
            document.getElementById('loading-spinner').classList.add('hidden');
            
            // Remplir les boutons
            btns.forEach((btn, index) => {
                const poke = results[index];
                btn.innerText = poke.name;
                btn.dataset.isCorrect = (poke.id === correctAnswerId);
                btn.disabled = false;
                btn.onclick = () => handleAnswer(btn);
            });

            startTimer();
        };

    } catch (error) {
        console.error("Erreur critique chargement question", error);
        alert("Erreur de connexion à l'Académie. Réessayez.");
        endGame();
    }
}

function startTimer() {
    timeLeft = TIME_PER_QUESTION;
    const bar = document.getElementById('timer-bar');
    
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        timeLeft -= 0.1;
        const pct = (timeLeft / TIME_PER_QUESTION) * 100;
        bar.style.width = pct + "%";

        // Couleurs
        if (pct > 50) bar.style.background = '#10b981';
        else if (pct > 20) bar.style.background = '#f59e0b';
        else bar.style.background = '#ef4444';

        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            handleTimeOut();
        }
    }, 100);
}

function handleAnswer(btn) {
    if (!isGameActive) return;
    clearInterval(timerInterval);

    // Révéler
    document.getElementById('pokemon-image-container').classList.remove('silhouette');

    const isCorrect = (btn.dataset.isCorrect === "true");

    if (isCorrect) {
        btn.classList.add('correct');
        processWin();
    } else {
        btn.classList.add('wrong');
        // Montrer la bonne réponse
        document.querySelectorAll('.answer-btn').forEach(b => {
            if (b.dataset.isCorrect === "true") b.classList.add('correct');
        });
        
        showFeedback("FAUX !", "#ef4444");
        setTimeout(() => endGame(), 1500);
    }
}

function handleTimeOut() {
    document.getElementById('pokemon-image-container').classList.remove('silhouette');
    showFeedback("TEMPS ÉCOULÉ !", "#ef4444");
    setTimeout(() => endGame(), 1500);
}

function processWin() {
    // Calcul Gain (Série * 2)
    const streakBonus = currentStreak * 2;
    const winAmount = BASE_REWARD + streakBonus;

    currentStreak++;
    if (currentStreak > bestStreak) bestStreak = currentStreak;
    score += winAmount;
    
    money += winAmount;
    localStorage.setItem('userMoney', money);
    syncMain(money);

    updateSidebarUI();
    showFeedback(`EXCELLENT ! +${winAmount}©`, "#10b981");

    setTimeout(() => {
        prepareNextQuestion();
    }, 1500);
}

function endGame() {
    isGameActive = false;
    document.getElementById('gen-select').disabled = false;
    
    setTimeout(() => {
        alert(`EXAMEN TERMINÉ !\n\nSérie atteinte : ${currentStreak}\nCrédits gagnés : ${score}©`);
        
        document.getElementById('game-screen').classList.add('hidden');
        document.getElementById('intro-screen').classList.remove('hidden');
        document.getElementById('btn-start').disabled = false;
        
        currentStreak = 0;
        updateSidebarUI();
    }, 500);
}

function showFeedback(text, color) {
    const el = document.getElementById('feedback-overlay');
    const txt = document.getElementById('feedback-text');
    txt.innerText = text;
    txt.style.color = color;
    el.classList.remove('hidden');
}

function updateSidebarUI() {
    document.getElementById('current-streak').innerText = currentStreak;
    document.getElementById('score-val').innerText = score;
    document.getElementById('best-streak-val').innerText = bestStreak;
    document.getElementById('bonus-val').innerText = (currentStreak * 2);
}

function syncMain(val) {
    if (window.opener && !window.opener.closed) {
        try {
            const el = window.opener.document.getElementById('user-money');
            if (el) el.innerText = val;
        } catch(e) {}
    }
}