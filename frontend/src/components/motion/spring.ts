import type { Transition } from 'motion/react';

/** 统一弹簧手感：Demo 1 验证过的参数，全站复用 */
export const SPRING: Transition = { type: 'spring', stiffness: 420, damping: 30, mass: 0.9 };
/** 更柔和的弹簧，用于大面板位移 */
export const SPRING_SOFT: Transition = { type: 'spring', stiffness: 280, damping: 28, mass: 0.9 };
/** 状态按钮按压弹簧 */
export const SPRING_PRESS: Transition = { type: 'spring', stiffness: 450, damping: 24 };
