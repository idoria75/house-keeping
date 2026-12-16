// Colour code from the design: strong = duty (obrigação), light = leisure (lazer),
// blend = together (juntos). Done tasks turn green. Work keeps the person's strong
// colour with stripes: it is shown but cannot be ticked.
export const NAMES = { ivan: 'Ivan', thai: 'Thai', both: 'Juntos' };
export const KINDS = { duty: 'Obrigação', leisure: 'Lazer', work: 'Trabalho' };

const stripes = (a, b) => `repeating-linear-gradient(135deg, ${a} 0 10px, ${b} 10px 20px)`;

export const COLORS = {
  'ivan-duty': ['#2F5BD3', '#FFFFFF'],
  'ivan-leisure': ['#DFE9FF', '#1E3F8F'],
  'ivan-work': [stripes('#2F5BD3', '#2952C2'), '#FFFFFF'],
  'thai-duty': ['#B8470A', '#FFFFFF'],
  'thai-leisure': ['#FFE1CC', '#7C3007'],
  'thai-work': [stripes('#B8470A', '#A63F09'), '#FFFFFF'],
  'both-duty': ['linear-gradient(135deg, #2F5BD3 15%, #B8470A 85%)', '#FFFFFF'],
  'both-leisure': ['linear-gradient(135deg, #DFE9FF 15%, #FFE1CC 85%)', '#33283F'],
  'both-work': [
    `${stripes('rgba(255,255,255,0)', 'rgba(255,255,255,0.08)')}, linear-gradient(135deg, #2F5BD3 15%, #B8470A 85%)`,
    '#FFFFFF',
  ],
};

export const DONE = ['#1E7A43', '#FFFFFF'];

export const LEGEND = [
  ['#2F5BD3', 'Ivan · obrigação'],
  ['#DFE9FF', 'Ivan · lazer'],
  ['#B8470A', 'Thai · obrigação'],
  ['#FFE1CC', 'Thai · lazer'],
  ['linear-gradient(135deg,#2F5BD3 15%,#B8470A 85%)', 'Juntos · obrigação'],
  ['linear-gradient(135deg,#DFE9FF 15%,#FFE1CC 85%)', 'Juntos · lazer'],
  ['repeating-linear-gradient(135deg, #8A8C93 0 5px, #74767D 5px 10px)', 'Trabalho (não conta)'],
  ['#1E7A43', 'Concluída'],
];

// Visible hours: 6h to 24h (18 rows).
export const FIRST_HOUR = 6;
export const HOUR_ROWS = 18;
