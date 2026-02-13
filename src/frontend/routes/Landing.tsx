import SpringTransition from "~/components/effects/SpringTransition";
import { ProtectedRoute } from "~/components/ProtectedRoute";

export const Landing = () => {
	return (
		<SpringTransition isActive={true}>
			<article className="w-7/8 mx-auto">
				<ProtectedRoute>
					<div>Hello World</div>
				</ProtectedRoute>
			</article>
		</SpringTransition>
	);
};
