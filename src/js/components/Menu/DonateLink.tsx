import React from 'react';
import { Link } from 'react-router-dom';

import { DONATE_URL, isDonationAppealOn } from '@/util/donation-appeal';

const USUAL_DONATE_URL = 'https://khalisfoundation.org/donate/';

interface Props {
  onClick?: () => void;
}

/**
 * The header's Donate button. Through 31 December 2026 it carries a "1" badge
 * and opens the year-end appeal's donation page.
 */
const DonateLink = ({ onClick }: Props) => {
  const isAppealOn = isDonationAppealOn();

  return (
    <Link
      className="donate-button-text"
      to={{ pathname: isAppealOn ? DONATE_URL : USUAL_DONATE_URL }}
      target="_blank"
      onClick={onClick}
    >
      Donate
      {isAppealOn && (
        <span className="donate-button-badge" aria-label="1 new">
          1
        </span>
      )}
    </Link>
  );
};

export default DonateLink;
