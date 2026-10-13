import { useState } from 'react';
import { Printer, RotateCcw, Ruler } from 'lucide-react';
import { notify } from '../services/notify';
import {
  DEFAULT_RECEIPT_AREA, RECEIPT_PAGE_MM, getReceiptArea, printReceiptAlignmentTest,
  resetReceiptArea, saveReceiptAreaFromTest
} from '../utils/printHtml';
import './ReceiptPrintSetup.css';

const describe = (area) => `${area.width} mm wide, starting ${area.left} mm from the left`;

// Fits printed receipts to the thermal printer connected to this computer. The printer cannot reach the
// whole paper, and where its printing starts differs by model, so it is measured with a printed ruler.
// The result is kept on this computer only, because the printer belongs to the computer, not the account.
const ReceiptPrintSetup = () => {
  const [area, setArea] = useState(getReceiptArea);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const isDefault = area.left === DEFAULT_RECEIPT_AREA.left && area.width === DEFAULT_RECEIPT_AREA.width;

  const printTest = () => {
    try { printReceiptAlignmentTest(); }
    catch { notify.error('The alignment test could not be sent to the printer. Check that the printer is connected, then try again.'); }
  };

  const save = (event) => {
    event.preventDefault();
    if (first === '' || last === '') {
      notify.warning('Enter both numbers from the printed test.');
      return;
    }
    const saved = saveReceiptAreaFromTest(first, last);
    if (!saved) {
      notify.warning(`Those numbers do not look right. The first must be lower than the last, both between 0 and ${RECEIPT_PAGE_MM}, and at least 31 apart. Nothing was changed.`);
      return;
    }
    setArea(saved);
    setFirst('');
    setLast('');
    notify.success(`Receipt area saved for this computer: ${describe(saved)}. Print a receipt to check it.`);
  };

  const reset = () => {
    setArea(resetReceiptArea());
    notify.success('Receipt area returned to the standard setting on this computer.');
  };

  const onlyNumber = (setter) => (event) => setter(event.target.value.replace(/[^0-9]/g, '').slice(0, 2));

  return (
    <section className="settings-hub-panel receipt-setup">
      <div className="receipt-setup-head">
        <span className="receipt-setup-icon" aria-hidden="true"><Ruler size={18} /></span>
        <div>
          <h3>Receipt printer alignment</h3>
          <p>Use this when a printed receipt is cut off on the left or right. It is set once on each computer that has a receipt printer.</p>
        </div>
      </div>

      <ol className="receipt-setup-steps">
        <li>
          <span>Print the test. It is a ruler with numbers across the paper.</span>
          <button type="button" className="settings-hub-secondary-btn" onClick={printTest}><Printer size={16} /> Print alignment test</button>
        </li>
        <li>
          <span>Look at the paper and enter the lowest and the highest number that printed completely.</span>
          <form className="receipt-setup-form" onSubmit={save}>
            <label>
              <span>Lowest number</span>
              <input inputMode="numeric" value={first} onChange={onlyNumber(setFirst)} placeholder="e.g. 6" aria-label="Lowest number printed completely" />
            </label>
            <label>
              <span>Highest number</span>
              <input inputMode="numeric" value={last} onChange={onlyNumber(setLast)} placeholder="e.g. 48" aria-label="Highest number printed completely" />
            </label>
            <button type="submit" className="settings-hub-primary-btn">Save</button>
          </form>
        </li>
        <li><span>Print a receipt. If an edge is still cut, print the test again and read the numbers once more.</span></li>
      </ol>

      <div className="receipt-setup-current">
        <span>On this computer: <strong>{describe(area)}</strong>{isDefault ? ' (standard setting)' : ''}</span>
        {!isDefault && <button type="button" className="settings-hub-secondary-btn" onClick={reset}><RotateCcw size={15} /> Use standard setting</button>}
      </div>
    </section>
  );
};

export default ReceiptPrintSetup;
