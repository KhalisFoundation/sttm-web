import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';

import DonateLink from '../DonateLink';

const renderOn = (date: Date) => {
  jest.spyOn(Date, 'now').mockReturnValue(date.getTime());
  render(
    <MemoryRouter>
      <DonateLink />
    </MemoryRouter>
  );
  return screen.getByRole('link', { name: /Donate/ });
};

describe("the header's Donate button", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('carries a "1" and opens the appeal\'s donation page through 31 December', () => {
    const link = renderOn(new Date(2026, 11, 31, 23, 59));

    expect(link.textContent).toBe('Donate1');
    expect(link.getAttribute('href')).toBe('https://dvn.org/onlinesangat');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('goes back to the usual Donate button from 1 January', () => {
    const link = renderOn(new Date(2027, 0, 1));

    expect(link.textContent).toBe('Donate');
    expect(link.getAttribute('href')).toBe(
      'https://khalisfoundation.org/donate/'
    );
  });
});
