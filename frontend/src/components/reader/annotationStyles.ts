import type { AnnotationColor } from '@/types';

export const ANNOTATION_COLORS: { value: AnnotationColor; label: string; fill: string }[] = [
  { value: 'lime', label: 'Lime', fill: '#d3e87c' },
  { value: 'apricot', label: 'Apricot', fill: '#f8bd92' },
  { value: 'blue', label: 'Blue', fill: '#a9bdff' },
];

export const fillFor = (color: AnnotationColor) => ANNOTATION_COLORS.find((item) => item.value === color)!.fill;
