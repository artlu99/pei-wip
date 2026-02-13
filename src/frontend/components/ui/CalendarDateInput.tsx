interface CalendarDateInputProps {
	date: string;
	setDate: (date: string) => void;
	isLoading: boolean;
}

export const CalendarDateInput = (props: CalendarDateInputProps) => {
	const { date, setDate, isLoading } = props;

	return (
		<label className="form-control max-w-5/12">
			<input
				type="date"
				name="date"
				required
				className="input input-bordered input-secondary w-full max-w-xs"
				value={date}
				onChange={(e) => setDate(e.target.value)}
				disabled={isLoading}
			/>
		</label>
	);
};
