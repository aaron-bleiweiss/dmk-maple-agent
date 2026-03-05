import Script from "next/script";

export default function TestPage() {
  return (
    <div style={{ padding: "40px", background: "white", minHeight: "100vh" }}>
      <h1>Widget Test Page</h1>
      <p>Testing the chat widget embed</p>
      <Script
        src="/widget.js"
        data-api=""
        data-accent-color="#275B4E"
        data-title="DMK Skin Revision"
        data-greeting="Hi! How can we help you today?"
        strategy="afterInteractive"
      />
    </div>
  );
}
