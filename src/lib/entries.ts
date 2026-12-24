import type { Racquet, ChangeableSpecs } from './specs-calculator';

/** The form's fields, with the range each entry must fall in to make sense as a racquet. */
export const FIELDS = {
	length: { min: 48, max: 74 },
	// These hoops are always big enough for the longest tip strip to end well above 4 and 8 o'clock.
	hoopLength: { min: 25, max: 42 },
	hoopWidth: { min: 18, max: 35 },
	currentWeight: { min: 100, max: 500 },
	currentBalance: { min: 20, max: 45 },
	currentSwingweight: { min: 50, max: 500 },
	targetWeight: { min: 100, max: 500 },
	targetBalance: { min: 20, max: 45 },
	targetSwingweight: { min: 50, max: 500 }
};

export type FieldName = keyof typeof FIELDS;
export type FieldErrors = Partial<Record<FieldName, string>>;

/** Reads the form's text into numbers, or says what is wrong with each field. */
export function readEntries(
	textOf: (name: FieldName) => string
): { racquet: Racquet; target: ChangeableSpecs } | { errors: FieldErrors } {
	const values = {} as Record<FieldName, number>;
	const errors: FieldErrors = {};
	for (const name of Object.keys(FIELDS) as FieldName[]) {
		const { min, max } = FIELDS[name];
		const text = textOf(name).trim();
		const value = Number(text);
		if (text === '' || !(value >= min && value <= max)) {
			errors[name] = `Enter a number from ${min} to ${max}.`;
		}
		values[name] = value;
	}
	if (Object.keys(errors).length > 0) return { errors };
	return {
		racquet: {
			length: values.length,
			hoop: { length: values.hoopLength, width: values.hoopWidth },
			specs: {
				weight: values.currentWeight,
				balance: values.currentBalance,
				swingweight: values.currentSwingweight
			}
		},
		target: {
			weight: values.targetWeight,
			balance: values.targetBalance,
			swingweight: values.targetSwingweight
		}
	};
}
