/* Site metadata and links. */

type SiteLink = { label: string; href: string };

export const site = {
	name: "Mihai-Cristian Farcaș",
	url: "https://mihaicristian.dev",
	jobTitle: "AI product engineer",
	/* My handle on X, for the cards there to name me. */
	x: "@mihaicristianf",
	description:
		"Mihai-Cristian Farcaș is an AI product engineer in Cluj-Napoca, Romania, building products end to end: open source, on the web, and native on every desktop.",
	links: [
		{ label: "X (Twitter)", href: "https://x.com/mihaicristianf" },
		{
			label: "GitHub",
			href: "https://github.com/mihaicristianfarcas",
		},
		{
			label: "LinkedIn",
			href: "https://www.linkedin.com/in/mihai-cristian-farca%C8%99-6660542a6/",
		},
		{
			label: "Email",
			href: "mailto:mihaicristianfarcas@gmail.com",
		},
	] satisfies SiteLink[],
};

export const person = {
	"@type": "Person",
	"@id": `${site.url}/#person`,
	name: site.name,
	alternateName: ["Mihai-Cristian Farcas", "Mihai Cristian Farcas"],
	url: `${site.url}/`,
	jobTitle: site.jobTitle,
	description: site.description,
	/* What I work on, for search engines to know me by. */
	knowsAbout: [
		"AI engineering",
		"Product engineering",
		"Large language models",
		"Retrieval-augmented generation",
		"AI agents",
		"Rust",
		"TypeScript",
		"Web development",
		"Cross-platform desktop apps",
		"Networking",
	],
	alumniOf: {
		"@type": "CollegeOrUniversity",
		name: "Babeș-Bolyai University",
		url: "https://www.ubbcluj.ro/",
	},
	homeLocation: {
		"@type": "Place",
		name: "Cluj-Napoca, Romania",
	},
	sameAs: site.links
		.filter((link) => link.href.startsWith("https://"))
		.map((link) => link.href),
};
