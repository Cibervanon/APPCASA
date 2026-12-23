// Personajes (avatares) disponibles en la app. Se comparten entre «Mi perfil» y «Familia».
export const AVATARS_FACES = ['🙂', '😎', '🤩', '🥳', '😜', '🤓', '😇', '👦', '👧', '🧒', '👶'];
export const AVATARS_ANIMALS = [
  '🦊', '🐼', '🐱', '🐶', '🐯', '🦄', '🐸', '🐵', '🐰', '🐨', '🐧', '🦁',
  '🐙', '🐢', '🦖', '🐝', '🐬', '🦉', '🐺', '🐷', '🐮', '🐹', '🦋', '🐳',
];
export const AVATARS_HEROES = ['🚀', '⚽', '🎮', '🎸', '🎨', '🧑‍🚀', '🦸', '🦸‍♀️', '🦸‍♂️', '🧙', '🧙‍♀️', '🧑‍🍳', '🧑‍🎤'];

// Lista para «Mi perfil»: caras, animales, héroes y aficiones.
export const AVATARS_PERSONAL = [...AVATARS_FACES, ...AVATARS_ANIMALS, ...AVATARS_HEROES];

// Listas para el panel de administración.
export const AVATARS_ADMIN = [
  '👩', '👨', '🧑', '👩‍🦰', '👨‍🦱', '👵', '👴', '👩‍🦱', '👨‍🦰', '🧔', '👱‍♀️', '👱‍♂️',
  ...AVATARS_PERSONAL,
];
export const AVATARS_CHILD = [...AVATARS_PERSONAL];
