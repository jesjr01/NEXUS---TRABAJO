export type RuntimeMode = 'development' | 'production';

export const RUNTIME_MODE: RuntimeMode =
  process.env.NODE_ENV === 'production'
    ? 'production'
    : 'development';
