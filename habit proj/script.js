// State management
let state = {
    habits: [], // Legacy backup/redundancy
    history: {},
    lastVisit: "",
    xp: 0,
    level: 1,
    streak: 0,
    theme: 'light',
    videoPlayedToday: false,
    lastFinishedDay: "",
    dailyHabits: {} // Map of dateStr -> Array of habit objects
};

// Constants
const XP_PER_TASK = 20;
const BASE_XP = 500;
const XP_INCREMENT = 250;

// DOM Elements
const habitsList = document.getElementById('habits-list');
const habitForm = document.getElementById('habit-form');
const habitInput = document.getElementById('habit-input');
const todayProgress = document.getElementById('today-progress');
const progressText = document.getElementById('progress-text');
const calendarDays = document.getElementById('calendar-days');
const calendarMonthYear = document.getElementById('calendar-month-year');
const currentDateEl = document.getElementById('current-date');
const prevMonthBtn = document.getElementById('prev-month');
const nextMonthBtn = document.getElementById('next-month');
const userLevelEl = document.getElementById('user-level');
const userStreakEl = document.getElementById('user-streak');
const xpProgressEl = document.getElementById('xp-progress');
const xpTextEl = document.getElementById('xp-text');
const themeToggleBtn = document.getElementById('theme-toggle');

let currentViewDate = new Date();
let isInitializing = false;
let selectedDateStr = "";

// Initialize
function init() {
    isInitializing = true;
    loadState();
    const today = getTodayString();
    selectedDateStr = today;
    
    // Apply theme
    document.documentElement.setAttribute('data-theme', state.theme);
    updateThemeIcon();

    // Check for daily reset
    if (state.lastVisit !== today) {
        handleDailyReset(today);
    }

    displayCurrentDate();
    renderHabits();
    renderCalendar();
    updateProgress();
    updateStatsDisplay();
    updateFinishDayButton();
    
    // Event Listeners
    habitForm.addEventListener('submit', addHabit);
    themeToggleBtn.addEventListener('click', toggleTheme);
    prevMonthBtn.addEventListener('click', () => {
        currentViewDate.setMonth(currentViewDate.getMonth() - 1);
        renderCalendar();
    });
    nextMonthBtn.addEventListener('click', () => {
        currentViewDate.setMonth(currentViewDate.getMonth() + 1);
        renderCalendar();
    });

    // Finish Day Button Event Listener
    const finishDayBtn = document.getElementById('finish-day-btn');
    if (finishDayBtn) {
        finishDayBtn.addEventListener('click', finishDay);
    }

    // Video overlay event listeners for click to close
    const videoOverlay = document.getElementById('video-overlay');
    const celebrationVideo = document.getElementById('celebration-video');
    if (celebrationVideo) {
        celebrationVideo.addEventListener('ended', () => {
            if (videoOverlay) {
                videoOverlay.classList.add('hidden');
            }
        });
    }

    if (videoOverlay) {
        videoOverlay.addEventListener('click', () => {
            if (celebrationVideo) {
                celebrationVideo.pause();
            }
            videoOverlay.classList.add('hidden');
        });
    }

    isInitializing = false;
}

function getTodayString() {
    return new Date().toISOString().split('T')[0];
}

function getYesterdayString() {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0];
}

function loadState() {
    const saved = localStorage.getItem('habitTrackerState');
    if (saved) {
        state = JSON.parse(saved);
        // Ensure new properties exist
        if (state.xp === undefined) state.xp = 0;
        if (state.level === undefined) state.level = 1;
        if (state.streak === undefined) state.streak = 0;
        if (state.theme === undefined) state.theme = 'light';
        if (state.videoPlayedToday === undefined) state.videoPlayedToday = false;
        if (state.lastFinishedDay === undefined) state.lastFinishedDay = "";
        if (state.dailyHabits === undefined) {
            state.dailyHabits = {};
        }

        // Migrate legacy state.habits if it exists
        const todayStr = getTodayString();
        if (state.habits && state.habits.length > 0 && !state.dailyHabits[todayStr]) {
            state.dailyHabits[todayStr] = JSON.parse(JSON.stringify(state.habits));
        }
    } else {
        const todayStr = getTodayString();
        state = {
            habits: [],
            history: {},
            lastVisit: todayStr,
            xp: 0,
            level: 1,
            streak: 0,
            theme: 'light',
            videoPlayedToday: false,
            lastFinishedDay: "",
            dailyHabits: {}
        };
        state.dailyHabits[todayStr] = [];
        saveState();
    }
}

function saveState() {
    localStorage.setItem('habitTrackerState', JSON.stringify(state));
}

function toggleTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    updateThemeIcon();
    saveState();
}

function updateThemeIcon() {
    const icon = themeToggleBtn.querySelector('i');
    if (state.theme === 'dark') {
        icon.className = 'fas fa-sun';
    } else {
        icon.className = 'fas fa-moon';
    }
}

function handleDailyReset(today) {
    const yesterdayStr = getYesterdayString();
    
    // Record the result of the last visit day
    if (state.lastVisit) {
        const lastHabits = getHabitsForDate(state.lastVisit);
        
        if (lastHabits.length > 0) {
            const completedCount = lastHabits.filter(h => h.completed).length;
            state.history[state.lastVisit] = {
                completed: completedCount,
                total: lastHabits.length
            };

            // Update Streak
            const ratio = completedCount / lastHabits.length;
            const alreadyFinishedLastVisit = state.lastFinishedDay === state.lastVisit;

            if (alreadyFinishedLastVisit) {
                // Streak already processed and incremented when clicking "Finish Day"
            } else if (ratio >= 0.7) {
                // User forgot to click Finish Day, but reached >= 70% progress. Let's award streak!
                if (state.lastVisit === yesterdayStr) {
                    state.streak++;
                    state.lastFinishedDay = state.lastVisit;
                } else {
                    state.streak = 1;
                    state.lastFinishedDay = state.lastVisit;
                }
            } else {
                // If we missed a day or didn't reach 70%, streak resets
                if (state.lastVisit === yesterdayStr) {
                    state.streak = 0;
                }
            }
        } else if (state.lastVisit === yesterdayStr) {
            // No habits yesterday but visited? Streak breaks.
            if (state.lastFinishedDay !== yesterdayStr) {
                state.streak = 0;
            }
        }
    }

    // Initialize habits for the new day
    if (!state.dailyHabits) {
        state.dailyHabits = {};
    }

    if (state.dailyHabits[today] && state.dailyHabits[today].length > 0) {
        // They planned today already! Just ensure they are all completed: false
        state.dailyHabits[today] = state.dailyHabits[today].map(h => ({ ...h, completed: false }));
        state.habits = state.dailyHabits[today];
    } else {
        // Carry over from the last visit day's habits
        const lastActiveDate = state.lastVisit;
        const lastActiveHabits = lastActiveDate ? getHabitsForDate(lastActiveDate) : [];
        if (lastActiveHabits.length > 0) {
            state.dailyHabits[today] = lastActiveHabits.map(h => ({ ...h, completed: false }));
        } else {
            state.dailyHabits[today] = [];
        }
        state.habits = state.dailyHabits[today];
    }

    state.lastVisit = today;
    state.videoPlayedToday = false; // Reset video celebration flag for the new day
    saveState();
}

displayCurrentDate();
function displayCurrentDate() {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    currentDateEl.textContent = new Date().toLocaleDateString('fr-FR', options);
}

// XP & Level Logic
function getXPForLevel(level) {
    return BASE_XP + (level - 1) * XP_INCREMENT;
}

// Global functions for inline event handlers
function toggleHabit(id) {
    const today = getTodayString();
    
    if (selectedDateStr !== today) {
        if (selectedDateStr < today) {
            alert("Vous ne pouvez pas modifier l'historique !");
        } else {
            alert("Vous ne pouvez pas cocher de tâches pour une date future !");
        }
        return;
    }
    
    if (state.lastFinishedDay === today) return;

    const habits = getHabitsForDate(selectedDateStr);
    const habit = habits.find(h => h.id === id);
    if (!habit) return;

    habit.completed = !habit.completed;
    
    if (habit.completed) {
        addXP(XP_PER_TASK);
    } else {
        removeXP(XP_PER_TASK);
    }

    state.habits = state.dailyHabits[today];
    updateHistoryToday();
    
    saveState();
    renderHabits();
    renderCalendar();
    updateProgress();
}

function deleteHabit(id) {
    const today = getTodayString();
    
    if (selectedDateStr < today) {
        alert("Vous ne pouvez pas modifier l'historique !");
        return;
    }
    
    if (selectedDateStr === today && state.lastFinishedDay === today) return;

    if (state.dailyHabits[selectedDateStr]) {
        state.dailyHabits[selectedDateStr] = state.dailyHabits[selectedDateStr].filter(h => h.id !== id);
    }

    if (selectedDateStr === today) {
        state.habits = state.dailyHabits[today];
        updateHistoryToday();
    }

    saveState();
    renderHabits();
    renderCalendar();
    updateProgress();
}

function addXP(amount) {
    state.xp += amount;
    
    // Add visual feedback
    const xpContainer = document.querySelector('.xp-container');
    xpContainer.classList.remove('level-up-flash');
    void xpContainer.offsetWidth; // Trigger reflow
    xpContainer.classList.add('level-up-flash');

    let xpNeeded = getXPForLevel(state.level);
    
    while (state.xp >= xpNeeded) {
        state.xp -= xpNeeded;
        state.level++;
        xpNeeded = getXPForLevel(state.level);
        alert(`Félicitations ! Vous avez atteint le niveau ${state.level} !`);
    }
    updateStatsDisplay();
}

function removeXP(amount) {
    state.xp = Math.max(0, state.xp - amount);
    updateStatsDisplay();
}

function updateStatsDisplay() {
    userLevelEl.textContent = `Niveau ${state.level}`;
    userStreakEl.textContent = `${state.streak} jour${state.streak > 1 ? 's' : ''}`;
    
    const xpNeeded = getXPForLevel(state.level);
    const percentage = (state.xp / xpNeeded) * 100;
    xpProgressEl.style.width = `${percentage}%`;
    xpTextEl.textContent = `${state.xp} / ${xpNeeded} XP`;
}

// Date selection helpers
function getHabitsForDate(dateStr) {
    if (!state.dailyHabits) {
        state.dailyHabits = {};
    }

    const todayStr = getTodayString();

    // If we have habits saved for this date, return them
    if (state.dailyHabits[dateStr]) {
        return state.dailyHabits[dateStr];
    }

    // If it's a past date and not saved, it means no habits were recorded
    if (dateStr < todayStr) {
        return [];
    }

    // If it's today, carry over from last visit day or start empty
    if (dateStr === todayStr) {
        const sortedDates = Object.keys(state.dailyHabits)
            .filter(d => d < todayStr)
            .sort((a, b) => b.localeCompare(a)); // Newest first

        if (sortedDates.length > 0) {
            const lastActiveDate = sortedDates[0];
            state.dailyHabits[todayStr] = state.dailyHabits[lastActiveDate].map(h => ({
                ...h,
                completed: false
            }));
        } else {
            state.dailyHabits[todayStr] = [];
        }
        saveState();
        return state.dailyHabits[todayStr];
    }

    // If it's a future date, carry over from the most recent day before it
    if (dateStr > todayStr) {
        const sortedDates = Object.keys(state.dailyHabits)
            .filter(d => d < dateStr)
            .sort((a, b) => b.localeCompare(a));

        if (sortedDates.length > 0) {
            const lastActiveDate = sortedDates[0];
            state.dailyHabits[dateStr] = state.dailyHabits[lastActiveDate].map(h => ({
                ...h,
                completed: false
            }));
        } else {
            state.dailyHabits[dateStr] = [];
        }
        saveState();
        return state.dailyHabits[dateStr];
    }

    return [];
}

function selectDate(dateStr) {
    selectedDateStr = dateStr;
    renderHabits();
    renderCalendar();
}

function updateHabitsTitle() {
    const titleEl = document.getElementById('habits-title');
    if (!titleEl) return;
    
    const today = getTodayString();
    if (selectedDateStr === today) {
        titleEl.textContent = "Mes Habitudes (Aujourd'hui)";
    } else {
        const dateObj = new Date(selectedDateStr);
        const options = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' };
        const formattedDate = dateObj.toLocaleDateString('fr-FR', options);
        const capitalizedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
        
        if (selectedDateStr < today) {
            titleEl.textContent = `Habitudes du ${capitalizedDate} (Historique)`;
        } else {
            titleEl.textContent = `Planning du ${capitalizedDate} (Futur)`;
        }
    }
}

// Habit Logic
function addHabit(e) {
    e.preventDefault();
    const today = getTodayString();
    
    if (selectedDateStr < today) {
        alert("Vous ne pouvez pas modifier l'historique !");
        return;
    }
    
    if (selectedDateStr === today && state.lastFinishedDay === today) {
        alert("La journée est terminée ! Vous ne pouvez plus ajouter de nouvelles habitudes aujourd'hui.");
        return;
    }
    
    const name = habitInput.value.trim();
    if (!name) return;

    const newHabit = {
        id: Date.now(),
        name: name,
        completed: false
    };

    if (!state.dailyHabits[selectedDateStr]) {
        state.dailyHabits[selectedDateStr] = [];
    }
    state.dailyHabits[selectedDateStr].push(newHabit);
    
    if (selectedDateStr === today) {
        state.habits = state.dailyHabits[today];
        updateHistoryToday();
    }
    
    habitInput.value = '';
    saveState();
    renderHabits();
    renderCalendar();
    updateProgress();
}

function updateHistoryToday() {
    const today = getTodayString();
    const habits = getHabitsForDate(today);
    if (habits.length === 0) {
        delete state.history[today];
    } else {
        const completed = habits.filter(h => h.completed).length;
        state.history[today] = {
            completed: completed,
            total: habits.length
        };
    }
}

function renderHabits() {
    habitsList.innerHTML = '';
    const today = getTodayString();
    
    const habits = getHabitsForDate(selectedDateStr);
    
    const isPast = selectedDateStr < today;
    const isFuture = selectedDateStr > today;
    const isTodayFinished = selectedDateStr === today && state.lastFinishedDay === today;
    
    const disableCheckbox = isPast || isFuture || isTodayFinished;
    const disableDelete = isPast || isTodayFinished;

    habits.forEach(habit => {
        const li = document.createElement('li');
        li.className = `habit-item ${habit.completed ? 'completed' : ''}`;
        li.innerHTML = `
            <input type="checkbox" ${habit.completed ? 'checked' : ''} ${disableCheckbox ? 'disabled' : ''} onchange="toggleHabit(${habit.id})">
            <span>${habit.name}</span>
            <button class="delete-habit" ${disableDelete ? 'disabled' : ''} onclick="deleteHabit(${habit.id})" ${disableDelete ? 'style="display:none;"' : ''}><i class="fas fa-trash"></i></button>
        `;
        habitsList.appendChild(li);
    });

    updateProgress();
    updateHabitsTitle();
    updateFinishDayButton();
}

function updateProgress() {
    const habits = getHabitsForDate(selectedDateStr);
    const total = habits.length;
    
    if (total === 0) {
        todayProgress.style.width = '0%';
        progressText.textContent = '0%';
        return;
    }
    const completed = habits.filter(h => h.completed).length;
    const percentage = Math.round((completed / total) * 100);
    todayProgress.style.width = `${percentage}%`;
    progressText.textContent = `${percentage}%`;

    // Only play celebration video if the selected date is today
    if (selectedDateStr === getTodayString()) {
        checkAndPlayCelebration(completed, total);
    }
}

// Celebration video logic
function checkAndPlayCelebration(completed, total) {
    if (isInitializing) return;
    if (total === 0) return;
    
    const ratio = completed / total;
    if (ratio >= 0.7) {
        if (!state.videoPlayedToday) {
            state.videoPlayedToday = true;
            saveState();
            playCelebrationVideo();
        }
    } else {
        // Reset celebration flag if ratio falls below 70% so they can trigger it again
        if (state.videoPlayedToday) {
            state.videoPlayedToday = false;
            saveState();
        }
    }
}

function playCelebrationVideo() {
    const overlay = document.getElementById('video-overlay');
    const video = document.getElementById('celebration-video');
    
    if (!overlay || !video) return;

    overlay.classList.remove('hidden');
    video.currentTime = 0;
    
    video.play().catch(error => {
        console.log("Lecture de la vidéo bloquée par le navigateur ou erreur: ", error);
    });
}

// Finish Day features
function finishDay() {
    const today = getTodayString();
    
    if (selectedDateStr !== today) {
        alert("Vous ne pouvez terminer que la journée en cours !");
        return;
    }
    
    // Check if already finished
    if (state.lastFinishedDay === today) {
        alert("Vous avez déjà terminé votre journée !");
        return;
    }

    const habits = getHabitsForDate(today);

    if (habits.length === 0) {
        alert("Ajoutez au moins une habitude avant de terminer votre journée !");
        return;
    }

    const completedCount = habits.filter(h => h.completed).length;
    const ratio = completedCount / habits.length;

    if (ratio < 0.7) {
        alert("Votre journée n'est pas encore productive (minimum 70% de complétion de vos habitudes) !");
        return;
    }

    // Mark as finished
    state.lastFinishedDay = today;
    
    // Add the day on to the streak
    state.streak++;

    // Update history for today
    state.history[today] = {
        completed: completedCount,
        total: habits.length
    };

    saveState();
    
    // Re-render components to apply locking
    renderHabits();
    updateFinishDayButton();
    renderCalendar();
    updateStatsDisplay();

    alert(`Félicitations ! Vous avez validé votre journée de façon productive ! Votre série est de ${state.streak} jour${state.streak > 1 ? 's' : ''} ! 🎉`);
}

function updateFinishDayButton() {
    const today = getTodayString();
    const finishDayBtn = document.getElementById('finish-day-btn');
    const finishDayContainer = document.querySelector('.finish-day-container');
    
    if (!finishDayBtn) return;

    // Only show the Finish Day button on the present day (today)
    if (selectedDateStr !== today) {
        if (finishDayContainer) finishDayContainer.style.display = 'none';
        finishDayBtn.style.display = 'none';
        
        // Form states for selected day
        if (selectedDateStr < today) {
            habitInput.disabled = true;
            const formBtn = habitForm.querySelector('button');
            if (formBtn) formBtn.disabled = true;
        } else {
            // Future day: can plan (add/remove)
            habitInput.disabled = false;
            const formBtn = habitForm.querySelector('button');
            if (formBtn) formBtn.disabled = false;
        }
        return;
    }

    // Present day is selected
    if (finishDayContainer) finishDayContainer.style.display = 'flex';
    finishDayBtn.style.display = 'flex';

    const isFinished = state.lastFinishedDay === today;

    if (isFinished) {
        finishDayBtn.disabled = true;
        finishDayBtn.innerHTML = '<i class="fas fa-check"></i> Journée Terminée ! ✔️';
        finishDayBtn.classList.add('finished');
        
        // Disable habit form
        habitInput.disabled = true;
        const formBtn = habitForm.querySelector('button');
        if (formBtn) formBtn.disabled = true;
    } else {
        finishDayBtn.disabled = false;
        finishDayBtn.innerHTML = '<i class="fas fa-check-double"></i> Terminer la journée';
        finishDayBtn.classList.remove('finished');
        
        // Enable habit form
        habitInput.disabled = false;
        const formBtn = habitForm.querySelector('button');
        if (formBtn) formBtn.disabled = false;
    }
}

// Calendar Logic
function renderCalendar() {
    const year = currentViewDate.getFullYear();
    const month = currentViewDate.getMonth();
    
    calendarMonthYear.textContent = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(currentViewDate);

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    calendarDays.innerHTML = '';

    // Empty cells for days before the 1st
    for (let i = 0; i < firstDay; i++) {
        const emptyDiv = document.createElement('div');
        calendarDays.appendChild(emptyDiv);
    }

    const todayStr = getTodayString();

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dayDiv = document.createElement('div');
        dayDiv.className = 'day';
        dayDiv.textContent = day;

        if (dateStr === todayStr) {
            dayDiv.classList.add('today');
        }

        if (dateStr === selectedDateStr) {
            dayDiv.classList.add('selected');
        }

        const dayData = state.history[dateStr];
        if (dayData && dayData.total > 0) {
            const ratio = dayData.completed / dayData.total;
            if (ratio >= 0.7) {
                dayDiv.classList.add('productive');
            } else {
                dayDiv.classList.add('not-productive');
            }
            dayDiv.title = `${dayData.completed}/${dayData.total} complétés`;
        }

        dayDiv.addEventListener('click', () => {
            selectDate(dateStr);
        });

        calendarDays.appendChild(dayDiv);
    }
}

// Global functions for inline event handlers
window.toggleHabit = toggleHabit;
window.deleteHabit = deleteHabit;

init();