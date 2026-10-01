const DEFAULT_TIME_ZONE = process.env.BUSINESS_TIMEZONE || 'Asia/Manila';

const pad = (value) => String(value).padStart(2, '0');

const getBusinessTimeZone = () => DEFAULT_TIME_ZONE;

const getParts = (value, timeZone = DEFAULT_TIME_ZONE) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const parts = formatter.formatToParts(value instanceof Date ? value : new Date(value));
  const map = {};
  parts.forEach((part) => {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  });
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second)
  };
};

const getBusinessDateKey = (value, timeZone = DEFAULT_TIME_ZONE) => {
  const parts = getParts(value, timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
};

const getDateFromBusinessKey = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3])
  };
};

const getOffsetMilliseconds = (value, timeZone = DEFAULT_TIME_ZONE) => {
  const parts = getParts(value, timeZone);
  const utcGuess = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return utcGuess - value.getTime();
};

const getBusinessDayBounds = (value, timeZone = DEFAULT_TIME_ZONE) => {
  const date = value instanceof Date ? value : new Date(value);
  const parts = getParts(date, timeZone);
  const middayUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  const offset = getOffsetMilliseconds(middayUtc, timeZone);
  const startUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0) - offset);
  const endUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, 0, 0, 0) - offset);
  return { start: startUtc, end: endUtc };
};

const getBusinessDayBoundsFromKey = (value, timeZone = DEFAULT_TIME_ZONE) => {
  const parsed = getDateFromBusinessKey(value);
  if (!parsed) return null;
  return getBusinessDayBounds(new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0)), timeZone);
};

const addDaysToBusinessKey = (value, amount, timeZone = DEFAULT_TIME_ZONE) => {
  const bounds = getBusinessDayBoundsFromKey(value, timeZone);
  if (!bounds) return null;
  const shifted = new Date(bounds.start.getTime() + (amount * 24 * 60 * 60 * 1000));
  return getBusinessDateKey(shifted, timeZone);
};

const getPresetRange = (preset = 'today', now = new Date(), timeZone = DEFAULT_TIME_ZONE) => {
  const todayKey = getBusinessDateKey(now, timeZone);
  if (preset === 'all') return { startKey: '1970-01-01', endKey: todayKey };
  if (preset === 'yesterday') {
    const key = addDaysToBusinessKey(todayKey, -1, timeZone);
    return {
      startKey: key,
      endKey: key
    };
  }
  if (preset === 'last-7') {
    return {
      // Replacement eligibility is inclusive: Day 0 through Day 7.
      startKey: addDaysToBusinessKey(todayKey, -7, timeZone),
      endKey: todayKey
    };
  }
  if (preset === 'this-week') {
    const currentBounds = getBusinessDayBounds(now, timeZone);
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(now);
    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const daysFromMonday = (weekdayMap[weekday] + 6) % 7;
    return {
      startKey: getBusinessDateKey(new Date(currentBounds.start.getTime() - daysFromMonday * 24 * 60 * 60 * 1000), timeZone),
      endKey: todayKey
    };
  }
  if (preset === 'this-month') {
    const parts = getParts(now, timeZone);
    return {
      startKey: `${parts.year}-${pad(parts.month)}-01`,
      endKey: todayKey
    };
  }
  if (preset === 'last-month') {
    const parts = getParts(now, timeZone);
    const lastMonth = parts.month === 1 ? 12 : parts.month - 1;
    const year = parts.month === 1 ? parts.year - 1 : parts.year;
    const first = `${year}-${pad(lastMonth)}-01`;
    const lastDay = new Date(Date.UTC(year, lastMonth, 0, 12, 0, 0));
    return {
      startKey: first,
      endKey: getBusinessDateKey(lastDay, timeZone)
    };
  }
  return {
    startKey: todayKey,
    endKey: todayKey
  };
};

const resolveDateRange = ({ preset, startDate, endDate, now = new Date(), timeZone = DEFAULT_TIME_ZONE }) => {
  const hasCustomRange = Boolean(startDate || endDate);
  const base = hasCustomRange
    ? {
      startKey: startDate || endDate || getBusinessDateKey(now, timeZone),
      endKey: endDate || startDate || getBusinessDateKey(now, timeZone)
    }
    : getPresetRange(preset, now, timeZone);

  const startBounds = getBusinessDayBoundsFromKey(base.startKey, timeZone);
  const endBounds = getBusinessDayBoundsFromKey(base.endKey, timeZone);
  if (!startBounds || !endBounds) {
    return null;
  }

  return {
    preset: hasCustomRange ? 'custom' : (preset || 'today'),
    startKey: base.startKey <= base.endKey ? base.startKey : base.endKey,
    endKey: base.startKey <= base.endKey ? base.endKey : base.startKey,
    start: (base.startKey <= base.endKey ? startBounds : endBounds).start,
    end: (base.startKey <= base.endKey ? endBounds : startBounds).end
  };
};

module.exports = {
  getBusinessTimeZone,
  getBusinessDateKey,
  getBusinessDayBounds,
  getBusinessDayBoundsFromKey,
  resolveDateRange
};
