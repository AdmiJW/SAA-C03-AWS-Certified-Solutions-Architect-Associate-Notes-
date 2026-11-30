export const SITE_TITLE = 'SAA-C03 Study Notes';
export const SITE_ORIGIN = 'https://admijw.github.io';
export const REPO_NAME = 'SAA-C03-AWS-Certified-Solutions-Architect-Associate-Notes-';
export const BASE_PATH = `/${REPO_NAME}/`;
export const REPOSITORY = `https://github.com/AdmiJW/${REPO_NAME}`;
export const SOURCE_BRANCH = 'master';
export const INTRODUCTION_SOURCE = '00 - A - Course Information.md';
/** @param {string} path */
export function withBase(path) { return `${BASE_PATH}${path.replace(/^\/+/, '')}`; }
