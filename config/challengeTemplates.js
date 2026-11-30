// Starter challenge definitions used by the catalog, join flow, and development seed.
// minimum and amximum based on goal type, less than / greater than?

const movement = minutes => ({ label: 'Intentional movement', unit: 'minutes', target: minutes, targetType: 'minimum' });
const reading = minutes => ({ label: 'Reading', unit: 'minutes', target: minutes, targetType: 'minimum' });
const screenTime = minutes => ({ label: 'Recreational screen time', unit: 'minutes', target: minutes, targetType: 'maximum' });

// For a personal goal,bool  a result of 1 means Met and 0 means Not met.
const hydration = {
  label: 'Personal hydration goal', unit: 'goal', target: 1, targetType: 'minimum', personalGoal: true
};
const nutrition = {
  label: 'Personal nutrition goal', unit: 'goal', target: 1, targetType: 'minimum', personalGoal: true
};

const templates = [
  {
    key: '75-hard', 
    name: '75 Hard', 
    category: '75-Day Challenges',
    icon: 'mountain', 
    duration: 75,
    description: 'Build a daily routine with movement, reading, and time offline.',
    dailyKpis: [movement(45), reading(20), screenTime(60), hydration, nutrition]
  },
  {
    key: '75-medium', 
    name: '75 Medium', 
    category: '75-Day Challenges', 
    icon: 'trail', duration: 75,
    description: 'Keep a steady daily routine with more flexibility.',
    dailyKpis: [movement(30), reading(15), screenTime(90), hydration, nutrition]
  },
  {
    key: '75-soft', 
    name: '75 Soft', 
    category: '75-Day Challenges', 
    icon: 'sprout', duration: 75,
    description: 'Start with a lighter routine and build consistency.',
    dailyKpis: [movement(20), reading(10), screenTime(120), hydration]
  },
  {
    key: '10k-steps', 
    name: '10K Steps', 
    category: 'Build a Daily Habit', 
    icon: 'footprints', 
    duration: 30,
    description: 'Build a daily walking habit.',
    dailyKpis: [{ label: 'Walk', unit: 'steps', target: 10000, targetType: 'minimum' }]
  },
  {
    key: 'read-30', 
    name: 'Read 30', 
    category: 'Build a Daily Habit', 
    icon: 'book', 
    duration: 30,
    description: 'Make time to read every day.',
    dailyKpis: [reading(30)]
  },
  {
    key: 'digital-detox', 
    name: 'Digital Detox', 
    category: 'Build a Daily Habit', 
    icon: 'phone', 
    duration: 30,
    description: 'Make more room for time offline.',
    dailyKpis: [screenTime(60)]
  }
];

// Starter groups run every day and have no screening questions.
module.exports = templates.map(template => ({ ...template, daysPerWeek: 7, screeningQuestions: [] }));
