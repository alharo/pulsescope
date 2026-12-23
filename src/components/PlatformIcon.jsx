import React from 'react';

export const PLATFORM_DISPLAY = {
  youtube: { label: 'YouTube', short: 'YT', color: '#DC2626' },
  instagram: { label: 'Instagram', short: 'IG', color: '#C026D3' },
  threads: { label: 'Threads', short: 'TH', color: 'var(--icon-threads)' },
  x: { label: 'X', short: 'X', color: 'var(--icon-x)' },
  reddit: { label: 'Reddit', short: 'RD', color: '#EA580C' },
  tiktok: { label: 'TikTok', short: 'TT', color: 'var(--icon-tiktok)' },
  open_social: { label: 'Social Web', short: 'SW', color: '#0284C7' },
  news: { label: 'News', short: 'NW', color: 'var(--icon-news)' },
};

export default function PlatformIcon({ platform, size = 14 }) {
  const color = PLATFORM_DISPLAY[platform]?.color || '#475569';
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true,
    style: { flexShrink: 0 },
  };

  switch (platform) {
    case 'youtube':
      return (
        <svg {...common}>
          <rect x="2" y="5" width="20" height="14" rx="4" fill={color} />
          <path d="M10 9.2L15.6 12L10 14.8V9.2Z" fill="#FFFFFF" />
        </svg>
      );
    case 'instagram':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" stroke={color} strokeWidth="2.1" />
          <circle cx="12" cy="12" r="4" stroke={color} strokeWidth="2" />
          <circle cx="17.2" cy="6.8" r="1.3" fill={color} />
        </svg>
      );
    case 'threads':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2" />
          <path
            d="M15.4 11.4c-.3-2.1-1.7-3.2-3.7-3.2-2.2 0-3.7 1.6-3.7 3.8 0 2.3 1.6 3.8 3.9 3.8 1.5 0 2.6-.6 3.2-1.6"
            stroke={color}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="12.2" cy="12" r="1.6" stroke={color} strokeWidth="1.7" />
        </svg>
      );
    case 'x':
      return (
        <svg {...common}>
          <path
            d="M4.5 4.5H8.8L13.1 10.6L18.4 4.5H20.3L14.1 11.7L20.8 20H16.5L11.8 13.5L6.2 20H4.2L10.8 12.3L4.5 4.5Z"
            fill={color}
          />
        </svg>
      );
    case 'reddit':
      return (
        <svg {...common}>
          <circle cx="12" cy="13.5" r="7" fill={color} />
          <circle cx="9.4" cy="13" r="1.2" fill="#FFFFFF" />
          <circle cx="14.6" cy="13" r="1.2" fill="#FFFFFF" />
          <path d="M9.2 16.4C10.2 17.3 13.8 17.3 14.8 16.4" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 6.5L13.5 3.6L17.2 4.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17.8" cy="4.8" r="1.4" fill={color} />
        </svg>
      );
    case 'tiktok':
      return (
        <svg {...common}>
          <path
            d="M14.2 3.5V15.3C14.2 17.4 12.5 19.1 10.4 19.1C8.3 19.1 6.6 17.4 6.6 15.3C6.6 13.2 8.3 11.5 10.4 11.5"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M14.2 6.8C15.4 8.6 17.2 9.6 19.4 9.7"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'open_social':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2" />
          <ellipse cx="12" cy="12" rx="4" ry="9" stroke={color} strokeWidth="1.7" />
          <path d="M3.5 9H20.5M3.5 15H20.5" stroke={color} strokeWidth="1.6" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" stroke={color} strokeWidth="2" />
          <path d="M7 9H17M7 13H17M7 17H13" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}
