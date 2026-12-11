import type { LabParameterDefinition, RangeContext } from '@/types/labTest.types';
import { computeFlag, isValidNumber } from '@/lib/labTestDefinitions';
import { FlagBadge } from './LabReportPrimitives';

interface LabResultTableProps {
  parameters: LabParameterDefinition[];
  values: Record<string, string>;
  onChange: (parameterKey: string, value: string) => void;
  context: RangeContext;
  invalidKeys: Set<string>;
  showRequiredErrors: boolean;
  disabled?: boolean;
}

export function LabResultTable({
  parameters,
  values,
  onChange,
  context,
  invalidKeys,
  showRequiredErrors,
  disabled,
}: LabResultTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50">
          <tr>
            {['Parameter', 'Result', 'Unit', 'Reference Range', 'Flag'].map((h) => (
              <th
                key={h}
                className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-100">
          {parameters.map((p) => {
            const raw = values[p.key] ?? '';
            const range = p.getRange(context);
            const flag = computeFlag(raw, range);
            const isEmpty = raw.trim() === '';
            const isInvalid = invalidKeys.has(p.key);
            const showEmptyError = showRequiredErrors && isEmpty;

            return (
              <tr key={p.key} className={flag === 'HIGH' || flag === 'LOW' ? 'bg-red-50/30' : undefined}>
                <td className="px-4 py-3 font-semibold text-black">{p.label}</td>
                <td className="px-4 py-3">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={raw}
                    disabled={disabled}
                    placeholder="—"
                    onChange={(e) => onChange(p.key, e.target.value)}
                    className={`w-28 rounded-lg border px-3 py-1.5 text-sm text-black focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-400 ${
                      isInvalid || showEmptyError
                        ? 'border-red-300 focus:ring-red-400'
                        : 'border-gray-300 focus:ring-teal-500'
                    }`}
                  />
                  {isInvalid && (
                    <p className="text-[11px] text-red-500 mt-1">Enter a valid number</p>
                  )}
                  {!isInvalid && showEmptyError && (
                    <p className="text-[11px] text-red-500 mt-1">Required</p>
                  )}
                </td>
                {/* Unit — read only, technician does not change it */}
                <td className="px-4 py-3 text-gray-600">{p.unit}</td>
                {/* Reference range — read only, derived from the test definition */}
                <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{range.label}</td>
                {/* Flag — system generated, never entered by hand */}
                <td className="px-4 py-3">
                  <FlagBadge flag={flag} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export { isValidNumber };
