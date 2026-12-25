export class Registry {
    #extractors = new Map();
    register(extractor) {
        this.#extractors.set(extractor.name, extractor);
        return this;
    }
    list() {
        return [...this.#extractors.values()];
    }
}
export const emptyModel = () => ({
    schemaVersion: 1,
    modules: [],
    dependencies: [],
    files: [],
    nestModules: [],
    endpoints: [],
    tables: [],
    unverified: [],
});
