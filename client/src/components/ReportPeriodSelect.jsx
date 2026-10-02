import { Calendar } from 'lucide-react';
import StyledSelect from './StyledSelect';
import './ReportPeriodSelect.css';

export default function ReportPeriodSelect({ value, onChange, options, label }) {
  return <div className="report-period-select">
    <Calendar className="report-period-select__calendar" size={18} aria-hidden="true" />
    <StyledSelect aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(option => <option key={option} value={option}>{option}</option>)}
    </StyledSelect>
  </div>;
}
