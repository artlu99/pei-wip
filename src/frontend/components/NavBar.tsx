import { useEffect } from "react";
import { PanicValueSpan } from "~/components/ui/Panic";
import { Themes } from "~/constants";
import { useNameQuery } from "~/hooks/queries/useNameQuery";
import { useAuth } from "~/hooks/use-auth";
import { useLocalStorageZustand, useZustand } from "~/hooks/use-zustand";

export const NavBar = () => {
	const { data } = useNameQuery();
	const { user, isAuthenticated, initiateGoogleLogin, logout } = useAuth();
	const { themeName, toggleTheme } = useLocalStorageZustand();
	const { panicMode, setAccounts, setPanicMode } = useZustand();

	useEffect(() => {
		if (!data) return;
		if (data.name) {
			setAccounts(data);
		}
	}, [data, setAccounts]);

	const handleLogout = () => {
		logout();
	};

	return (
		<div className="navbar">
			<div className="navbar-start">
				<div className="flex-none text-gradient">
					<a className="btn btn-ghost text-xl" href="/">
						<i className="ri-capsule-line"></i>
						{data?.name ?? "Nebula Tap"}
					</a>
				</div>
			</div>

			<div className="navbar-end">
				<div className="flex gap-4 items-center">
					<button type="button" onClick={toggleTheme} className="btn btn-ghost">
						<i
							className={`${
								themeName === Themes.LIGHT ? "ri-moon-line" : "ri-sun-line"
							} text-xl`}
						/>
					</button>

					{isAuthenticated ? (
						panicMode ? (
							<button
								type="button"
								onClick={() => setPanicMode(false)}
								className="btn btn-ghost"
							>
								<i className="ri-eye-line text-xl" />
							</button>
						) : (
							<div className="flex gap-4 items-center">
								<div className="dropdown dropdown-end">
									<PanicValueSpan>
										<button
											type="button"
											tabIndex={0}
											className="btn btn-ghost gap-2"
										>
											<div className="avatar">
												<div className="w-8 rounded-full">
													{user?.avatar_url ? (
														<img
															src={user.avatar_url}
															alt={user?.name ?? "<no avatar>"}
														/>
													) : (
														<i className="ri-user-line text-2xl" />
													)}
												</div>
											</div>
											<span className="hidden sm:inline">
												{user?.name || user?.login}
											</span>
											<i className="ri-arrow-down-s-line text-xs"></i>
										</button>
									</PanicValueSpan>
									<ul className="dropdown-content menu bg-base-200 rounded-box z-1 w-52 p-2 shadow-xl">
										<li className="menu-title">
											<button
												type="button"
												onClick={() => setPanicMode(true)}
												className="btn btn-ghost"
											>
												{user?.name ?? user?.login}
											</button>
										</li>
										{user?.email && (
											<li className="disabled">
												<span className="text-xs opacity-70">{user.email}</span>
											</li>
										)}
										<li>
											<button
												onClick={handleLogout}
												className="text-info"
												type="button"
											>
												<i className="ri-logout-box-line" />
												Sign out
											</button>
										</li>
									</ul>
								</div>
							</div>
						)
					) : (
						<button
							onClick={initiateGoogleLogin}
							className="btn btn-info btn-sm gap-2"
							type="button"
						>
							<span className="hidden sm:inline">Sign in</span>
							<i className="ri-google-fill" />
						</button>
					)}
				</div>
			</div>
		</div>
	);
};
