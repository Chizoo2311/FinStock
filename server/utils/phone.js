// Every contact number in FinStock is a Philippine mobile number written the local way: 11 digits starting with 09.
const PH_MOBILE_REGEX = /^09\d{9}$/;
const PH_MOBILE_MESSAGE = 'must be 11 digits starting with 09 (for example 09171234567)';

const isPhilippineMobile = (value) => PH_MOBILE_REGEX.test(String(value ?? '').trim());
// Optional fields may be left blank.
const isBlankOrPhilippineMobile = (value) => String(value ?? '').trim() === '' || isPhilippineMobile(value);

module.exports = { PH_MOBILE_REGEX, PH_MOBILE_MESSAGE, isPhilippineMobile, isBlankOrPhilippineMobile };
