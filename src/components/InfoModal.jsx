import React, { useEffect, useRef } from "react";
import "./InfoModal.css";

const InfoModal = ({ isOpen, onClose }) => {
  const dialog = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const node = dialog.current;
    const previous = document.activeElement;
    node.showModal?.();
    return () => {
      node.close?.();
      previous?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="help-title"
      className="modal-overlay"
      onCancel={onClose}
      onClick={onClose}
    >
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" aria-label="Close help" onClick={onClose}>
          ×
        </button>
        <h2 id="help-title">bigpictures</h2>
        <p>
          no need to try to parse google images to find the least pixelated
          image of your favorite pink floyd record.
        </p>
        <p>
          bigpictures searches across multiple music databases to find the
          highest resolution album artwork available. simple, fast, mostly just
          works.
        </p>
        <h3>How it works</h3>
        <ul>
          <li>Type an album name (and/or artist name!)</li>
          <li>Click any result to get the highest resolution version</li>
          <li>If one source fails, it automatically tries others</li>
        </ul>
        <p className="modal-footer">
          art make the world go round. thank you for creating.
        </p>
      </div>
    </dialog>
  );
};

export default InfoModal;
