import type { Config } from 'tailwindcss';

// Design tokens from docs/05-ui-spec.md.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#1F7A55', hover: '#17603F', soft: '#E8F5EE' },
        income: '#16A34A',
        expense: '#DC2626',
        warning: '#F59E0B',
        info: '#3B82F6',
        text: { heading: '#0F172A', body: '#475569', muted: '#94A3B8' },
        border: '#E5E7EB',
        surface: '#FFFFFF',
        page: '#FAFAFA',
      },
      borderRadius: {
        card: '12px',
        control: '8px',
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      fontSize: {
        'page-title': ['30px', { lineHeight: '36px', fontWeight: '700' }],
        'card-title': ['16px', { lineHeight: '24px', fontWeight: '600' }],
      },
    },
  },
  plugins: [],
} satisfies Config;
