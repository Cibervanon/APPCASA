import type { TaskFrequency } from '../types';

export interface TaskTemplate {
  id: string;
  name: string;
  icon: string;
  rate: string;
  frequency: TaskFrequency;
  subtasks: string[];
  desc: string;
}

export const TASK_TEMPLATES: TaskTemplate[] = [
  {
    id: 'cuarto-semanal',
    name: 'Cuarto recogido toda la semana',
    icon: '🛏️',
    rate: '5,00',
    frequency: 'weekly',
    subtasks: [],
    desc: 'Se revisa al final de la semana (domingo).',
  },
  {
    id: 'limpieza-bano',
    name: 'Limpieza del baño',
    icon: '🚿',
    rate: '3,00',
    frequency: 'daily',
    subtasks: ['Lavabo y espejo', 'Inodoro', 'Suelo', 'Cambiar toallas'],
    desc: '4 subtareas; cuenta como una tarea al terminarlas.',
  },
  {
    id: 'cocina-completa',
    name: 'Recoger la cocina',
    icon: '🍽️',
    rate: '2,00',
    frequency: 'daily',
    subtasks: ['Recoger platos', 'Vaciar o cargar lavavajillas', 'Limpiar encimera'],
    desc: '3 subtareas rápidas después de comer o cenar.',
  },
  {
    id: 'ordenar-mesa',
    name: 'Poner y recoger la mesa',
    icon: '🥄',
    rate: '1,00',
    frequency: 'daily',
    subtasks: ['Poner cubiertos y vasos', 'Recoger al terminar', 'Pasar bayeta'],
    desc: 'Ideal para comidas en familia.',
  },
  {
    id: 'ropa-semanal',
    name: 'Ropa limpia en su sitio',
    icon: '👕',
    rate: '3,00',
    frequency: 'weekly',
    subtasks: [],
    desc: 'Ropa sucia en el cesto y limpia guardada.',
  },
  {
    id: 'ayuda-especial',
    name: 'Ayuda especial del día',
    icon: '✨',
    rate: '4,00',
    frequency: 'special',
    subtasks: [],
    desc: 'Tarea puntual con aviso a los hijos.',
  },
];
