// Colour code from the design: strong = duty (obrigação), light = leisure (lazer),
// blend = together (juntos). Done tasks turn green.
export const NAMES = { ivan: 'Ivan', thai: 'Thai', both: 'Juntos' };

export const COLORS = {
  'ivan-duty': ['#2F5BD3', '#FFFFFF'],
  'ivan-leisure': ['#DFE9FF', '#1E3F8F'],
  'thai-duty': ['#B8470A', '#FFFFFF'],
  'thai-leisure': ['#FFE1CC', '#7C3007'],
  'both-duty': ['linear-gradient(135deg, #2F5BD3 15%, #B8470A 85%)', '#FFFFFF'],
  'both-leisure': ['linear-gradient(135deg, #DFE9FF 15%, #FFE1CC 85%)', '#33283F'],
};

export const DONE = ['#1E7A43', '#FFFFFF'];

export const LEGEND = [
  ['#2F5BD3', 'Ivan · obrigação'],
  ['#DFE9FF', 'Ivan · lazer'],
  ['#B8470A', 'Thai · obrigação'],
  ['#FFE1CC', 'Thai · lazer'],
  ['linear-gradient(135deg,#2F5BD3 15%,#B8470A 85%)', 'Juntos · obrigação'],
  ['linear-gradient(135deg,#DFE9FF 15%,#FFE1CC 85%)', 'Juntos · lazer'],
  ['#1E7A43', 'Concluída'],
];

// Visible hours: 7h to 23h (16 rows).
export const FIRST_HOUR = 7;
export const HOUR_ROWS = 16;
