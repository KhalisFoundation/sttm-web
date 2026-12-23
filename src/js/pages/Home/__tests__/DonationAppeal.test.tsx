import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import DonationAppeal from '../DonationAppeal';

const LINES = [
  'ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖਾਲਸਾ, ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਿਹ',
  'SikhiToTheMax needs your help.',
  'We want to keep building it for you and your sangat, and we can’t do it alone. If it has been part of your day, please give before Dec 31, while your year-end seva is still doubled.',
];

const setToday = (date: Date) => {
  jest.useFakeTimers();
  jest.setSystemTime(date);
};

describe('the year-end appeal on the home page', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('through 31 December', () => {
    beforeEach(() => setToday(new Date(2026, 11, 24, 12)));

    it('shows the three lines in order', () => {
      const { container } = render(<DonationAppeal />);
      const shown = Array.from(container.querySelectorAll('p')).map((p) =>
        p.textContent
      );
      expect(shown).toEqual(LINES);
    });

    it('links to the donation page and the note, each in a new tab', () => {
      render(<DonationAppeal />);
      const links = screen.getAllByRole('link');
      expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
        ['Help ♥︎', 'https://dvn.org/onlinesangat'],
        [
          'Read More',
          'https://khalisfoundation.substack.com/p/i-need-your-help-with-khalis',
        ],
      ]);
      links.forEach((a) => expect(a).toHaveAttribute('target', '_blank'));
    });

    it('has no close button', () => {
      render(<DonationAppeal />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('is still there on the last evening', () => {
      setToday(new Date(2026, 11, 31, 23, 59));
      render(<DonationAppeal />);
      expect(screen.getByText(LINES[1])).toBeInTheDocument();
    });
  });

  it('is gone from 1 January', () => {
    setToday(new Date(2027, 0, 1, 0, 0));
    const { container } = render(<DonationAppeal />);
    expect(container).toBeEmptyDOMElement();
  });
});
