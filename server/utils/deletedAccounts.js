// A staff account deleted from the archive keeps its record, so sales, stock and audit history still show who
// did what, but it gives up its sign-in email and phone number so the same person can be added again.
const releasedEmail = (id) => `deleted+${id}@archive.invalid`;

const releasedContactFields = (id) => ({
  ownerEmailAddress: releasedEmail(id),
  businessEmail: releasedEmail(id),
  ownerContactNumber: '',
  isActive: false
});

module.exports = { releasedEmail, releasedContactFields };
