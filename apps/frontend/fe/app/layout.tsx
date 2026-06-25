import './global.css';

export const metadata = {
  title: 'Advanced RAG',
  description: 'Hybrid retrieval + reranking with streaming, cited answers',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
