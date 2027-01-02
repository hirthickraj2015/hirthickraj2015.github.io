// Invented, neutral course data for tests and local previews. Nothing here is real.

const step = (id, title, kind, minutes, extra = {}) => ({
  id, title, kind, minutes, core: true,
  resource: { title: 'Field guide, chapter 2', url: 'https://example.org/guide' },
  deliverable: 'A short script with three passing checks',
  scope: 'Read the two sections on sorting seeds. Copy each example into a scratch file and run it.',
  skip: 'The appendix on rare varieties.',
  ...extra,
});

const ACTS = [['act1', 'Soil', 'The Root Warden'], ['act2', 'Water', 'The Silt Keeper'], ['act3', 'Light', 'The Glass Moth'],
  ['act4', 'Wind', 'The Gale Ox'], ['act5', 'Frost', 'The Rime Crab'], ['act6', 'Harvest', 'The Barn Colossus'],
  ['act7', 'Market', 'The Crate Serpent']];

export function fixtureContent({ filler = 0 } = {}) {
  const acts = ACTS.map(([id, title, name], i) => ({
    id, num: i + 1, title,
    boss: {
      id: `b${i + 1}`, name, week: i * 2 + 2, brief: `Grow a working ${title.toLowerCase()} bed and show it to someone.`,
      criteria: [{ id: `b${i + 1}.c1`, label: 'Keep a written log of every planting' },
        { id: `b${i + 1}.c2`, label: 'Publish a photo of the finished bed' }],
      hook: 'It only falls to work you can show.', shipFirst: 'One planted row and its photo. Labels can wait.',
    },
  }));
  const weeks = [];
  for (let num = 1; num <= 14; num += 1) {
    const act = acts[Math.floor((num - 1) / 2)].id;
    let steps = [
      step(`s${num}.a`, 'Sort seeds by season', 'learn', 90),
      step(`s${num}.b`, 'Build a watering timer', 'build', 75),
    ];
    if (num === 1) steps.push(step('s1.opt', 'Name the old varieties', 'learn', 40, { core: false }));
    if (num === 3) steps.push(step('s3.cal', 'Send seed orders', 'interview', 60, { from: '2027-04-01' }));
    for (let k = 0; k < filler; k += 1) steps.push(step(`s${num}.f${k}`, `Weed bed ${k + 1}`, 'build', 120));
    weeks.push({
      num, act, theme: 'Beds and timers', why: 'Gardens that are planned on paper survive dry weeks.',
      quest: { title: 'Lay out one bed', criteria: [] }, steps,
    });
  }
  const dsa = Array.from({ length: 24 }, (_, i) => ({
    id: `p${i + 1}`, num: i + 1, title: `Count the pebbles ${i + 1}`, url: 'https://example.org/puzzle',
    pattern: ['counting', 'two pointers', 'stacks'][i % 3], difficulty: 'easy', week: Math.floor(i / 2) + 1,
    hint: 'Keep a tally.', why: 'Counting shows up everywhere.', core: i % 4 !== 3,
  }));
  const milestones = [
    { id: 'ms.b', date: '2027-03-01', kind: 'publish', title: 'Write up the drip barrel', why: 'Something to show.', url: null },
    { id: 'ms.a', date: '2027-01-15', kind: 'apply', title: 'Seed library application closes', why: 'Long shot, worth a page.', url: 'https://example.org/apply', outside: true },
  ];
  return { version: 2, target: '2027-07-01', hoursPerWeek: 20, acts, weeks, dsa, papers: [], cards: [], milestones, cuts: ['s9.b', 's4.a'] };
}

export function fixtureProfile() {
  return {
    pitch30: 'I grow things on a small plot and write down what works.',
    pitch2min: 'I started with two pots on a windowsill. Now I run a plot with timed watering and a planting log.',
    strengths: [{ claim: 'Keeps careful records', evidence: 'Three seasons of planting logs', source: 'logbook' }],
    gaps: [{ gap: 'Never built an irrigation loop', why: 'Most plots need one', fixStepIds: ['s1.b'], risk: 'high' }],
    stories: [{ id: 'st1', title: 'The dry fortnight', situation: 'No rain for two weeks.', task: 'Keep seedlings alive.',
      action: 'Rigged a drip line from a barrel.', result: 'Most seedlings lived.', use: ['problem solving'], confidence: 'med', missing: ['How many seedlings'] }],
    projects: [{ name: 'Drip barrel', oneLiner: 'A gravity fed watering line.',
      hardQuestions: [{ q: 'What happens when the barrel runs dry?', strongPoints: ['A float switch', 'A visible gauge'], trap: 'Saying it cannot happen' }] }],
    drills: [{ id: 'd1', topic: 'Soil', q: 'How would you tell if a bed drains badly?',
      strongPoints: ['Dig a test hole and time the water', 'Look for moss and yellow leaves'], followUp: 'What would you change first?', source: 'own notes' }],
    employers: [{ name: 'Northfield Nursery', roles: 'Junior grower', format: 'A walk round the beds, then a chat', evidence: 'listing', lead: 'none', fitNote: 'Values record keeping', checked: '2027-01-01' }],
    questions: [{ id: 'q1', q: 'Tell me about a season that went wrong.', why: 'Builds a failure story' }],
  };
}
