import React, { useState, useCallback, useEffect, useRef } from "react";
import Result from "./components/Result";
import InfoModal from "./components/InfoModal";
import searchCache from "./utils/searchCache";
import { API_ORDER, searchWithFallback } from "./utils/albumSearch";
import { buttonKeyHandlers } from "./utils/keyboard";
import "./App.css";

const ResultList = React.memo(function ResultList({ results, isGridView, useJPG, fadingOut }) {
  return results.map((album, index) => (
    <Result
      key={album.id}
      album={album}
      priority={index < (isGridView ? 4 : 2)}
      list={!isGridView}
      useJPG={useJPG}
      fadingOut={fadingOut}
    />
  ));
});

function App() {
  // Get initial preferences from localStorage or OS
  const getUserPreferences = () => {
    const storedTheme = localStorage.getItem("theme");
    const storedView = localStorage.getItem("viewType");
    const storedFormat = localStorage.getItem("imageFormat");

    // If user has set a theme, use it. Otherwise, use OS preference
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;
    const defaultTheme =
      storedTheme !== null ? storedTheme === "dark" : prefersDark;

    return {
      theme: defaultTheme,
      view: storedView ? storedView === "grid" : true,
      format: storedFormat === "jpg" ? true : false,
    };
  };

  const [prefs] = useState(getUserPreferences);
  const [searchTerm, setSearchTerm] = useState("");
  // Each search is its own object: a new object means a new request, even for
  // a term searched before or the same term with a different API
  const [searchRequest, setSearchRequest] = useState({ term: "", api: "itunes" });
  const debouncedSearchTerm = searchRequest.term;
  // Results remember the request that produced them, so loading is derived:
  // it's whenever the current request hasn't produced results yet
  const [searchResults, setSearchResults] = useState({ request: null, results: [] });
  const [isDarkMode, setIsDarkMode] = useState(prefs.theme);
  const [useJPG, setUseJPG] = useState(prefs.format);
  const [isGridView, setIsGridView] = useState(prefs.view);

  const searchInputRef = useRef(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Expose cache clearing function globally for testing
  useEffect(() => {
    window.clearSearchCache = () => {
      searchCache.clear();
    };
    // Expose function to test specific API
    window.testAPI = (apiName) => {
      if (API_ORDER.includes(apiName.toLowerCase())) {
        const api = apiName.toLowerCase();
        setSearchRequest((prev) => ({ ...prev, api }));
        console.log(`✅ Switched to ${apiName} API. Try searching now!`);
      } else {
        console.warn(`Invalid API. Valid options: ${API_ORDER.join(", ")}`);
      }
    };
    return () => {
      delete window.clearSearchCache;
      delete window.testAPI;
    };
  }, []);

  // Listen for OS theme changes
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (e) => {
      // Only update if user hasn't set a preference
      if (localStorage.getItem("theme") === null) {
        setIsDarkMode(e.matches);
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-theme",
      isDarkMode ? "dark" : "light"
    );

  }, [isDarkMode]);

  const toggleTheme = useCallback(() => {
    localStorage.setItem("theme", isDarkMode ? "light" : "dark");
    setIsDarkMode(!isDarkMode);
  }, [isDarkMode]);

  const toggleFormat = useCallback(() => {
    setUseJPG((prev) => {
      localStorage.setItem("imageFormat", !prev ? "jpg" : "png");
      return !prev;
    });
  }, []);

  // Add effect to ensure view preference is always synced with localStorage
  useEffect(() => {
    localStorage.setItem("viewType", isGridView ? "grid" : "list");
  }, [isGridView]);

  const submit = useCallback((term, retry = false) => {
    setSearchRequest(prev => !retry && prev.term === term ? prev : { ...prev, term });
  }, []);

  const query = searchTerm.trim();
  useEffect(() => {
    if (query === debouncedSearchTerm) return;
    const cached = searchCache.hasFresh(searchRequest.api + ":" + query);
    const timeoutId = setTimeout(() => submit(query), cached ? 0 : 250);
    return () => clearTimeout(timeoutId);
  }, [query, debouncedSearchTerm, searchRequest.api, submit]);

  // Run the search, falling back through the other APIs for this search only
  useEffect(() => {
    if (!searchRequest.term) return;

    // Abort in-flight requests when the term changes so stale results never land
    const controller = new AbortController();

    searchWithFallback(searchRequest.term, searchRequest.api, {
      signal: controller.signal,
    }).then(({ api, results, failed }) => {
      if (controller.signal.aborted) return;
      if (api) console.log(`Showing results from ${api}`);
      setSearchResults({ request: searchRequest, results, failed });
    });

    return () => controller.abort();
  }, [searchRequest]);

  const isLoading =
    debouncedSearchTerm !== "" && searchResults.request !== searchRequest;
  const debouncedResults = debouncedSearchTerm ? searchResults.results : [];

  // Results fade out while the input differs from the term they were fetched
  // for, and fade back in if the input is changed back before the debounce fires
  const resultsAreStale = query !== debouncedSearchTerm;

  const handleSearch = useCallback((event) => {
    setSearchTerm(event.target.value);
    if (!event.target.value.trim()) submit("");
  }, [submit]);

  const handleTitleClick = useCallback(() => {
    setSearchTerm("");
    submit("");
  }, [submit]);

  // Add global keypress handler
  useEffect(() => {
    if (isModalOpen) return;
    const handleKeyPress = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Backspace" && !e.isComposing) {
        e.preventDefault();
        handleTitleClick();
        return;
      }
      // Ignore if user is typing in an input, a button already handled the key,
      // or it's a special key
      if (
        e.defaultPrevented ||
        e.key.length !== 1 || e.isComposing ||
        (e.key === " " && e.target.closest("button, a, [role='button']")) ||
        e.target.matches("input, textarea") || e.target.isContentEditable ||
        e.metaKey || e.ctrlKey || e.altKey
      ) {
        return;
      }

      // Focus search input and simulate typing
      if (searchInputRef.current) {
        searchInputRef.current.focus();
      }
    };

    document.addEventListener("keydown", handleKeyPress);
    return () => document.removeEventListener("keydown", handleKeyPress);
  }, [isModalOpen, handleTitleClick]);

  return (
    <div className="App">
      <div className="header-controls">
        <div className="format-controls">
          <span>PNG</span>
          <label className="switch">
            <input
              type="checkbox"
              checked={useJPG}
              onChange={toggleFormat}
              aria-label="Toggle image format"
            />
            <span className="slider"></span>
          </label>
          <span>JPG</span>
        </div>
        <div className="right-controls">
          <button
            className="help-button"
            onClick={() => setIsModalOpen(true)}
            aria-label="Show help"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12" y2="17" strokeLinecap="round" />
            </svg>
          </button>
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
          >
            {isDarkMode ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="header-section">
        <h1
          className="site-title"
          onClick={handleTitleClick}
          {...buttonKeyHandlers(handleTitleClick)}
          role="button"
          tabIndex={0}
        >
          bigpictures.xyz
        </h1>
        <div className="search-container">
          <input
            ref={searchInputRef}
            type="text"
            className="search-input"
            placeholder="Enter Album/Single Name"
            value={searchTerm}
            onChange={handleSearch}
            aria-label="Search albums or artists"
            enterKeyHint="search"
            onKeyDown={e => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) submit(query);
            }}
          />
          {searchTerm && (
            <button className="clear-search" aria-label="Clear search" onClick={() => { handleTitleClick(); searchInputRef.current?.focus(); }}>×</button>
          )}
        </div>
        <div className="view-toggle">
          <button
            className={`view-button ${isGridView ? "active" : ""}`}
            onClick={() => setIsGridView(true)}
            aria-pressed={isGridView}
            aria-label="Toggle grid view"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="currentColor"
            >
              <path d="M3 3h7v7H3V3zm11 0h7v7h-7V3zm0 11h7v7h-7v-7zm-11 0h7v7H3v-7z" />
            </svg>
          </button>
          <button
            className={`view-button ${!isGridView ? "active" : ""}`}
            onClick={() => setIsGridView(false)}
            aria-pressed={!isGridView}
            aria-label="Toggle list view"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="currentColor"
            >
              <path d="M3 4h18v2H3V4zm0 7h18v2H3v-2zm0 7h18v2H3v-2z" />
            </svg>
          </button>
        </div>
      </div>

      <div className="results-section">
        <div
          className={`results-grid ${!isGridView ? "list-view" : ""}`}
        >
          {isLoading ? (
            <div className="loading" role="status" aria-label="Searching">
              <div className="loading-dot"></div>
              <div className="loading-dot"></div>
              <div className="loading-dot"></div>
            </div>
          ) : query && !resultsAreStale && !debouncedResults.length ? (
            <div className="search-message" role="status">
              <p>{searchResults.failed
                ? "Couldn't finish searching. Check your connection or try again."
                : "No artwork found. Try another album title or artist."}</p>
              <button onClick={() => submit(query, true)}>Retry</button>
            </div>
          ) : (
            <ResultList
              results={debouncedResults}
              isGridView={isGridView}
              useJPG={useJPG}
              fadingOut={resultsAreStale}
            />
          )}
        </div>
      </div>

      <InfoModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}

export default App;
