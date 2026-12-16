// ===== State Management =====
let allPhrases = [];
let currentPhraseIndex = 0;
let currentPhrase = null;
let answerChars = [];
let poolChars = [];
let gameActive = false;
let sessionOrder = [];

// ===== LocalStorage Keys =====
const STORAGE_KEYS = {
    played: 'cantonese_played',
    correct: 'cantonese_correct'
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

        // Handle CSV with commas in values (simple parser)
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

// ===== View Management =====
function showDashboard() {
    document.getElementById('dashboard-view').classList.remove('hidden');
    document.getElementById('game-view').classList.add('hidden');
    document.getElementById('back-btn').classList.add('hidden');
    gameActive = false;
    updateDashboardStats();
}

function showGame() {
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('game-view').classList.remove('hidden');
    document.getElementById('back-btn').classList.remove('hidden');
}

// ===== Game Logic =====
function startGame() {
    if (allPhrases.length === 0) {
        alert('No phrases loaded yet. Please wait...');
        return;
    }

    // Shuffle phrases for this session
    sessionOrder = shuffleArray([...Array(allPhrases.length).keys()]);
    currentPhraseIndex = 0;
    gameActive = true;

    showGame();
    loadPhrase();
}

function loadPhrase() {
    if (currentPhraseIndex >= sessionOrder.length) {
        // All phrases done, reshuffle
        sessionOrder = shuffleArray([...Array(allPhrases.length).keys()]);
        currentPhraseIndex = 0;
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
    // Clear answer area
    const answerArea = document.getElementById('answer-area');
    answerArea.innerHTML = '<div class="answer-placeholder">Tap characters below to build your answer</div>';
    answerArea.parentElement.classList.remove('correct', 'wrong');

    // Hide jyutping
    document.getElementById('jyutping-reveal').classList.add('hidden');

    // Hide feedback
    const feedback = document.getElementById('feedback');
    feedback.classList.add('hidden');
    feedback.classList.remove('success', 'failure');

    // Show give up, hide next
    document.getElementById('giveup-btn').classList.remove('hidden');
    document.getElementById('next-btn').classList.add('hidden');
}

function generatePool() {
    const correctChars = currentPhrase.Cantonese.split('');
    const distractors = generateDistractors(correctChars, 2 + Math.floor(Math.random() * 2));

    // Combine and shuffle
    poolChars = shuffleArray([...correctChars, ...distractors]);

    renderPool();
}

function generateDistractors(correctChars, count) {
    // Collect all individual characters from other phrases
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

    // If not enough distractors from other phrases, use random ones
    if (charArray.length === 0) {
        // Fallback: use common Chinese characters not in the answer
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

        // Check if this tile has been used (moved to answer area)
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

    // Mark pool tile as used
    const poolTiles = document.querySelectorAll('.pool-tile');
    poolTiles[poolIndex].classList.add('used');

    // Update answer area
    renderAnswer();

    // Check if answer is correct
    checkAnswer();
}

function removeFromAnswer(answerIndex) {
    if (!gameActive) return;

    const removed = answerChars.splice(answerIndex, 1)[0];

    // Unmark pool tile
    const poolTiles = document.querySelectorAll('.pool-tile');
    poolTiles[removed.poolIndex].classList.remove('used');

    // Update answer area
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

function checkAnswer() {
    const userAnswer = answerChars.map(a => a.char).join('');
    const correctAnswer = currentPhrase.Cantonese;

    if (userAnswer === correctAnswer) {
        handleCorrect();
    }
}

function handleCorrect() {
    gameActive = false;

    // Visual feedback
    const answerSection = document.querySelector('.answer-section');
    answerSection.classList.add('correct');

    // Show success feedback
    showFeedback(true, 'Correct! Well done! 🎉');

    // Reveal jyutping
    revealJyutping();

    // Play TTS
    speakCantonese(currentPhrase.Cantonese);

    // Update stats
    incrementStat(STORAGE_KEYS.played);
    incrementStat(STORAGE_KEYS.correct);

    // Show confetti
    createConfetti();

    // Show next button, hide give up
    document.getElementById('giveup-btn').classList.add('hidden');
    document.getElementById('next-btn').classList.remove('hidden');
}

function giveUp() {
    if (!gameActive) return;
    gameActive = false;

    // Visual feedback
    const answerSection = document.querySelector('.answer-section');
    answerSection.classList.add('wrong');

    // Show the correct answer in the answer area
    answerChars = [];
    const correctChars = currentPhrase.Cantonese.split('');
    const answerArea = document.getElementById('answer-area');
    answerArea.innerHTML = '';

    correctChars.forEach(char => {
        const tile = document.createElement('div');
        tile.className = 'answer-tile';
        tile.textContent = char;
        tile.style.background = 'linear-gradient(135deg, #ff6b6b, #ee5a24)';
        tile.style.cursor = 'default';
        answerArea.appendChild(tile);
    });

    // Show failure feedback
    showFeedback(false, `The answer was: ${currentPhrase.Cantonese}`);

    // Reveal jyutping
    revealJyutping();

    // Play TTS
    speakCantonese(currentPhrase.Cantonese);

    // Update stats
    incrementStat(STORAGE_KEYS.played);

    // Show next button, hide give up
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
        // Cancel any ongoing speech
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-HK'; // Cantonese (Hong Kong)
        utterance.rate = 0.8;
        utterance.pitch = 1;

        // Try to find a Cantonese/Chinese voice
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
            // Fallback to any Chinese voice
            const chineseVoice = voices.find(v => v.lang.startsWith('zh'));
            if (chineseVoice) {
                utterance.voice = chineseVoice;
            }
        }

        window.speechSynthesis.speak(utterance);
    }
}

// Preload voices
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

        // Remove after animation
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
