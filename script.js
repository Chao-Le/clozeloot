// ===== State Management =====
let allPhrases = [];
let currentPhraseIndex = 0;
let currentPhrase = null;
let answerChars = [];
let poolChars = [];
let gameActive = false;
let sessionOrder = [];
let sessionCorrect = 0; // Track correct answers in current session

// ===== LocalStorage Keys =====
const STORAGE_KEYS = {
    played: 'cantonese_played',
    correct: 'cantonese_correct',
    phraseStats: 'cantonese_phrase_stats' // New: stores { "1": 0, "2": 5, ... }
};

// ===== Initialize App =====
document.addEventListener('DOMContentLoaded', () => {
    loadCSVData();
    updateDashboardStats();
});

// ===== CSV Parser =====
function parseCSV(text) {
    const lines = text.trim().split('\n');
    const headers = lines[0].split(',').map(h => h.trim());
    const data = [];

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const values = [];
        let current = '';
        let inQuotes = false;

        for (let j = 0; j < line.length; j++) {
            const char = line[j];
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        values.push(current.trim());

        const row = {};
        headers.forEach((header, idx) => {
            row[header] = values[idx] || '';
        });
        data.push(row);
    }

    return data;
}

// ===== Load Data =====
async function loadCSVData() {
    try {
        const response = await fetch('data.csv');
        const text = await response.text();
        allPhrases = parseCSV(text);
        document.getElementById('stat-total').textContent = allPhrases.length;
    } catch (error) {
        console.error('Error loading CSV:', error);
        alert('Failed to load data.csv. Make sure the file exists in the same directory.');
    }
}

// ===== Dashboard Stats =====
function updateDashboardStats() {
    const played = getStat(STORAGE_KEYS.played);
    const correct = getStat(STORAGE_KEYS.correct);
    const accuracy = played > 0 ? Math.round((correct / played) * 100) : 0;

    document.getElementById('stat-total').textContent = allPhrases.length;
    document.getElementById('stat-played').textContent = played;
    document.getElementById('stat-accuracy').textContent = accuracy + '%';
}

function getStat(key) {
    return parseInt(localStorage.getItem(key)) || 0;
}

function incrementStat(key) {
    const current = getStat(key);
    localStorage.setItem(key, current + 1);
}
function getPhraseStats() {
    const stats = localStorage.getItem(STORAGE_KEYS.phraseStats);
    return stats ? JSON.parse(stats) : {};
}

function incrementPhraseStat(phraseId) {
    const stats = getPhraseStats();
    stats[phraseId] = (stats[phraseId] || 0) + 1;
    localStorage.setItem(STORAGE_KEYS.phraseStats, JSON.stringify(stats));
}
// ===== View Management =====
function showDashboard() {
    document.getElementById('dashboard-view').classList.remove('hidden');
    document.getElementById('game-view').classList.add('hidden');
    document.getElementById('results-view').classList.add('hidden');
    document.getElementById('back-btn').classList.add('hidden');
    gameActive = false;
    updateDashboardStats();
}

function showGame() {
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('game-view').classList.remove('hidden');
    document.getElementById('results-view').classList.add('hidden');
    document.getElementById('back-btn').classList.remove('hidden');
}

function showResults() {
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('game-view').classList.add('hidden');
    document.getElementById('results-view').classList.remove('hidden');
    document.getElementById('back-btn').classList.add('hidden');
    gameActive = false;

    const total = sessionOrder.length;
    document.getElementById('result-correct').textContent = `${sessionCorrect}/${total}`;
    const percentage = total > 0 ? Math.round((sessionCorrect / total) * 100) : 0;
    document.getElementById('result-percentage').textContent = `${percentage}%`;
}

// ===== Game Logic =====
function startGame() {
    if (allPhrases.length === 0) {
        alert('No phrases loaded yet. Please wait...');
        return;
    }

    const stats = getPhraseStats();
    const sessionSize = Math.min(10, allPhrases.length);

    // Map each phrase to its play count (defaults to 0 if never played)
    const phrasesWithCounts = allPhrases.map((phrase, index) => ({
        index: index,
        id: phrase.id,
        plays: stats[phrase.id] || 0
    }));

    // Sort by play count ascending (least played first)
    phrasesWithCounts.sort((a, b) => a.plays - b.plays);

    // Take the top 'sessionSize' least played phrases
    const selectedSubset = phrasesWithCounts.slice(0, sessionSize);
    
    // Shuffle this subset so the order within the session isn't always identical
    sessionOrder = shuffleArray(selectedSubset).map(item => item.index);
    
    currentPhraseIndex = 0;
    sessionCorrect = 0;
    gameActive = true;

    showGame();
    loadPhrase();
}

function loadPhrase() {
    if (currentPhraseIndex >= sessionOrder.length) {
        // Session complete, show results
        showResults();
        return;
    }

    currentPhrase = allPhrases[sessionOrder[currentPhraseIndex]];
    answerChars = [];
    gameActive = true;

    // Update progress
    const progress = ((currentPhraseIndex) / sessionOrder.length) * 100;
    document.getElementById('progress-bar').style.width = progress + '%';
    document.getElementById('progress-text').textContent =
        `${currentPhraseIndex + 1} / ${sessionOrder.length}`;

    // Set English prompt
    document.getElementById('prompt-english').textContent = currentPhrase.English;

    // Reset UI
    resetGameUI();

    // Generate character pool with distractors
    generatePool();
}

function resetGameUI() {
    const answerArea = document.getElementById('answer-area');
    answerArea.innerHTML = '<div class="answer-placeholder">Tap characters below to build your answer</div>';
    answerArea.parentElement.classList.remove('correct', 'wrong');

    // ADD THIS LINE: Reset the answer label back to default for the next phrase
    document.querySelector('.answer-label').textContent = 'Your Answer:';

    document.getElementById('jyutping-reveal').classList.add('hidden');

    const feedback = document.getElementById('feedback');
    feedback.classList.add('hidden');
    feedback.classList.remove('success', 'failure');

    document.getElementById('giveup-btn').classList.remove('hidden');
    document.getElementById('next-btn').classList.add('hidden');
}

function generatePool() {
    const correctChars = currentPhrase.Cantonese.split('');
const distractors = generateDistractors(correctChars, 1 + Math.floor(Math.random() * 4));
    
    poolChars = shuffleArray([...correctChars, ...distractors]);
    renderPool();
}

function generateDistractors(correctChars, count) {
    const allChars = new Set();
    const correctSet = new Set(correctChars);

    allPhrases.forEach(phrase => {
        const chars = phrase.Cantonese.split('');
        chars.forEach(char => {
            if (!correctSet.has(char)) {
                allChars.add(char);
            }
        });
    });

    const charArray = Array.from(allChars);

    if (charArray.length === 0) {
        const fallbackChars = '的是一不了在有人這中大來上國個到說們為子和你地出会也時要就那得可年還發對能好都自看家過學將以什公後動中方點前所生本當無但從想實天小已今開外太如面而部因最長進此通理';
        const fallbackArray = fallbackChars.split('').filter(c => !correctSet.has(c));
        return shuffleArray(fallbackArray).slice(0, count);
    }

    return shuffleArray(charArray).slice(0, count);
}

function renderPool() {
    const pool = document.getElementById('char-pool');
    pool.innerHTML = '';

    poolChars.forEach((char, index) => {
        const tile = document.createElement('div');
        tile.className = 'pool-tile';
        tile.textContent = char;
        tile.dataset.index = index;
        tile.dataset.char = char;

        if (tile.dataset.used === 'true') {
            tile.classList.add('used');
        }

        tile.addEventListener('click', () => moveToAnswer(index));
        pool.appendChild(tile);
    });
}

function moveToAnswer(poolIndex) {
    if (!gameActive) return;

    const char = poolChars[poolIndex];
    answerChars.push({ char, poolIndex });

    const poolTiles = document.querySelectorAll('.pool-tile');
    poolTiles[poolIndex].classList.add('used');

    renderAnswer();
    checkAnswer();
}

function removeFromAnswer(answerIndex) {
    if (!gameActive) return;

    const removed = answerChars.splice(answerIndex, 1)[0];

    const poolTiles = document.querySelectorAll('.pool-tile');
    poolTiles[removed.poolIndex].classList.remove('used');

    renderAnswer();
}

function renderAnswer() {
    const answerArea = document.getElementById('answer-area');
    answerArea.innerHTML = '';

    if (answerChars.length === 0) {
        answerArea.innerHTML = '<div class="answer-placeholder">Tap characters below to build your answer</div>';
        return;
    }

    answerChars.forEach((item, index) => {
        const tile = document.createElement('div');
        tile.className = 'answer-tile';
        tile.textContent = item.char;
        tile.addEventListener('click', () => removeFromAnswer(index));
        answerArea.appendChild(tile);
    });
}
function showFinalAnswer() {
    const answerArea = document.getElementById('answer-area');
    answerArea.innerHTML = '';
    
    const finalText = document.createElement('div');
    finalText.className = 'final-answer-text';
    finalText.textContent = currentPhrase.Cantonese;
    
    answerArea.appendChild(finalText);
}
function checkAnswer() {
    const userAnswer = answerChars.map(a => a.char).join('');
    const correctAnswer = currentPhrase.Cantonese;

    if (userAnswer === correctAnswer) {
        handleCorrect();
    }
}

function handleCorrect() {
    gameActive = false;
    sessionCorrect++; // Increment session correct count

    const answerSection = document.querySelector('.answer-section');
    answerSection.classList.add('correct');
    
    // ---> ADD THIS LINE <---
    showFinalAnswer();

    showFeedback(true, 'Correct! Well done! 🎉');
    revealJyutping();
    speakCantonese(currentPhrase.Cantonese);

    incrementStat(STORAGE_KEYS.played);
    incrementStat(STORAGE_KEYS.correct);
    incrementPhraseStat(currentPhrase.id); // <-- Add this line

    createConfetti();

    document.getElementById('giveup-btn').classList.add('hidden');
    document.getElementById('next-btn').classList.remove('hidden');
}

function giveUp() {
    if (!gameActive) return;
    gameActive = false;

    // 1. Capture the user's input before clearing it
    const userAnswer = answerChars.map(a => a.char).join('') || '(empty)';

    const answerSection = document.querySelector('.answer-section');
    answerSection.classList.add('wrong');

    // 2. Change the label above the answer area to "Correct Answer:"
    const answerLabel = document.querySelector('.answer-label');
    answerLabel.textContent = 'Correct Answer:';

    answerChars = [];
    const answerArea = document.getElementById('answer-area');
    answerArea.innerHTML = '';

    // 3. Show the correct answer as a SINGLE tile containing the full text.
    // This keeps the visual style identical to the user's answer tiles, 
    // but presents it as one unified line instead of separate characters.
    const tile = document.createElement('div');
    tile.className = 'answer-tile';
    tile.textContent = currentPhrase.Cantonese;
    tile.style.background = 'linear-gradient(135deg, #ff6b6b, #ee5a24)';
    tile.style.cursor = 'default';
    tile.style.width = 'auto';       // Allows the tile to expand to fit the full text
    tile.style.padding = '0 20px';   // Adds horizontal spacing so it looks proportional
    tile.style.height = '52px';      // Matches the height of standard answer tiles
    tile.style.fontSize = '22px';    // Matches the font size of standard answer tiles
    
    answerArea.appendChild(tile);

    // 4. Update feedback to show the user's input (the 'failure' class ensures it stays in red font)
    showFeedback(false, `Your answer was: ${userAnswer}`);
    
    revealJyutping();
    
    // 5. TTS still reads the correct answer, as requested
    speakCantonese(currentPhrase.Cantonese);

    incrementStat(STORAGE_KEYS.played);

    document.getElementById('giveup-btn').classList.add('hidden');
    document.getElementById('next-btn').classList.remove('hidden');
}

function revealJyutping() {
    const jyutpingReveal = document.getElementById('jyutping-reveal');
    const jyutpingText = document.getElementById('jyutping-text');
    jyutpingText.textContent = currentPhrase.jyutping;
    jyutpingReveal.classList.remove('hidden');
}

function showFeedback(isCorrect, message) {
    const feedback = document.getElementById('feedback');
    const icon = document.getElementById('feedback-icon');
    const text = document.getElementById('feedback-text');

    feedback.classList.remove('hidden', 'success', 'failure');
    feedback.classList.add(isCorrect ? 'success' : 'failure');
    icon.textContent = isCorrect ? '✓' : '✗';
    text.textContent = message;
}

function nextPhrase() {
    currentPhraseIndex++;
    loadPhrase();
}

// ===== Text-to-Speech =====
function speakCantonese(text) {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-HK';
        utterance.rate = 0.8;
        utterance.pitch = 1;

        const voices = window.speechSynthesis.getVoices();
        const cantoneseVoice = voices.find(v =>
            v.lang === 'zh-HK' ||
            v.lang === 'yue-HK' ||
            v.lang.startsWith('zh-HK') ||
            v.name.includes('Cantonese') ||
            v.name.includes('Hong Kong')
        );

        if (cantoneseVoice) {
            utterance.voice = cantoneseVoice;
        } else {
            const chineseVoice = voices.find(v => v.lang.startsWith('zh'));
            if (chineseVoice) {
                utterance.voice = chineseVoice;
            }
        }

        window.speechSynthesis.speak(utterance);
    }
}

if ('speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
    };
}

// ===== Confetti Effect =====
function createConfetti() {
    const colors = ['#6c63ff', '#ff6b9d', '#00d4aa', '#ffd700', '#8b5cf6', '#00b894'];
    const count = 30;

    for (let i = 0; i < count; i++) {
        const piece = document.createElement('div');
        piece.className = 'confetti-piece';
        piece.style.left = Math.random() * 100 + 'vw';
        piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        piece.style.animationDelay = Math.random() * 0.8 + 's';
        piece.style.animationDuration = (2 + Math.random() * 1.5) + 's';
        piece.style.width = (6 + Math.random() * 8) + 'px';
        piece.style.height = (6 + Math.random() * 8) + 'px';
        piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';

        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 3500);
    }
}

// ===== Utility Functions =====
function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// ===== Expose functions to window for inline onclick handlers =====
window.showDashboard = showDashboard;
window.startGame = startGame;
window.giveUp = giveUp;
window.nextPhrase = nextPhrase;

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js')
        .then(() => console.log('Service Worker registered'))
        .catch(err => console.error('Service Worker registration failed:', err));
}
