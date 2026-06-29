import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import {
  Page,
  Layout,
  Card,
  TextField,
  Button,
  BlockStack,
  InlineStack,
  Text,
  Banner,
  Badge,
  Box,
  Divider,
  Icon,
  EmptyState,
} from "@shopify/polaris";
import { MegaphoneIcon, CheckCircleIcon, AlertCircleIcon } from "@shopify/polaris-icons";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function App() {
  const [text, setText] = useState("");
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null); // { tone, title, body }

  const loadAll = useCallback(async () => {
    try {
      const [a, h] = await Promise.all([
        axios.get(`${API}/announcement`),
        axios.get(`${API}/announcement/history`),
      ]);
      setCurrent(a.data?.announcement || null);
      setHistory(h.data?.items || []);
      if (a.data?.announcement?.text && !text) setText(a.data.announcement.text);
    } catch (e) {
      console.error(e);
    }
  }, [text]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    if (!text.trim()) {
      setToast({ tone: "warning", title: "Please enter some announcement text." });
      return;
    }
    setLoading(true);
    setToast(null);
    try {
      const { data } = await axios.post(`${API}/announcement`, { text: text.trim() });
      const synced = data?.sync?.ok;
      const skipped = data?.sync?.skipped;
      setToast({
        tone: synced ? "success" : "warning",
        title: synced
          ? "Saved and synced to Shopify."
          : skipped
          ? "Saved to database. Shopify sync skipped — add credentials in backend/.env."
          : "Saved to database. Sync status unknown.",
        body: data?.sync?.reason || null,
      });
      await loadAll();
    } catch (err) {
      const detail = err?.response?.data?.detail || err?.response?.data || {};
      setToast({
        tone: "critical",
        title: "Could not sync to Shopify.",
        body: detail?.details || detail?.error || err.message,
      });
      await loadAll();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Page
      title="Storefront Announcement"
      subtitle="Type a message, hit Save, and it appears on every page of your Shopify storefront via metafields."
      titleMetadata={<Badge tone="info">my_app.announcement</Badge>}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <InlineStack gap="200" blockAlign="center">
                <Icon source={MegaphoneIcon} tone="base" />
                <Text variant="headingMd" as="h2">
                  Announcement editor
                </Text>
              </InlineStack>

              {toast && (
                <Banner
                  tone={toast.tone}
                  title={toast.title}
                  onDismiss={() => setToast(null)}
                >
                  {toast.body ? <p>{toast.body}</p> : null}
                </Banner>
              )}

              <div data-testid="announcement-text-input">
                <TextField
                  label="Announcement text"
                  value={text}
                  onChange={setText}
                  autoComplete="off"
                  multiline={2}
                  maxLength={500}
                  showCharacterCount
                  placeholder="e.g. Free shipping on orders over $50"
                  helpText="This text is stored in MongoDB (audit log) and synced to the Shopify Shop metafield 'my_app.announcement'."
                />
              </div>

              <InlineStack align="end" gap="200">
                <div data-testid="announcement-save-btn">
                  <Button
                    variant="primary"
                    loading={loading}
                    onClick={handleSave}
                  >
                    Save announcement
                  </Button>
                </div>
              </InlineStack>
            </BlockStack>
          </Card>
        </Layout.Section>

        <Layout.Section variant="oneThird">
          <Card>
            <BlockStack gap="300">
              <Text variant="headingMd" as="h2">
                Current value
              </Text>
              {current ? (
                <BlockStack gap="200">
                  <Box
                    background="bg-surface-secondary"
                    padding="300"
                    borderRadius="200"
                    data-testid="current-announcement-box"
                  >
                    <Text as="p" variant="bodyMd" tone="base">
                      {current.text}
                    </Text>
                  </Box>
                  <InlineStack gap="200" blockAlign="center">
                    <Icon
                      source={current.syncedToShopify ? CheckCircleIcon : AlertCircleIcon}
                      tone={current.syncedToShopify ? "success" : "warning"}
                    />
                    <Text as="span" variant="bodySm" tone="subdued">
                      {current.syncedToShopify
                        ? `Synced to ${current.shop || "Shopify"}`
                        : current.syncError || "Not synced to Shopify"}
                    </Text>
                  </InlineStack>
                  <Text as="span" variant="bodySm" tone="subdued">
                    Updated {formatDate(current.updatedAt || current.createdAt)}
                  </Text>
                </BlockStack>
              ) : (
                <Text as="p" tone="subdued">
                  No announcement yet.
                </Text>
              )}
            </BlockStack>
          </Card>
        </Layout.Section>

        <Layout.Section>
          <Card>
            <BlockStack gap="300">
              <Text variant="headingMd" as="h2">
                Audit history (last 25)
              </Text>
              <Divider />
              {history.length === 0 ? (
                <EmptyState
                  heading="No history yet"
                  image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                >
                  <p>Saved announcements will appear here.</p>
                </EmptyState>
              ) : (
                <BlockStack gap="200">
                  {history.map((h) => (
                    <Box
                      key={h.id || h._id}
                      padding="300"
                      background="bg-surface"
                      borderColor="border"
                      borderWidth="025"
                      borderRadius="200"
                      data-testid="history-row"
                    >
                      <InlineStack align="space-between" blockAlign="start" gap="400" wrap={false}>
                        <BlockStack gap="100">
                          <Text as="p" variant="bodyMd">
                            {h.text}
                          </Text>
                          <Text as="span" variant="bodySm" tone="subdued">
                            {formatDate(h.updatedAt || h.createdAt)}
                          </Text>
                        </BlockStack>
                        <Badge tone={h.syncedToShopify ? "success" : "attention"}>
                          {h.syncedToShopify ? "Synced" : "Local only"}
                        </Badge>
                      </InlineStack>
                    </Box>
                  ))}
                </BlockStack>
              )}
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

export default App;
