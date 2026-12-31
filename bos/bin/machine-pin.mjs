/** What a business's own machine is built from: the two numbers of `bedrock-machine` in `platform.json`, as the app keeps them. */
export const machinePin = ({ pins }) => { const { commit, sha256 } = pins['bedrock-machine']; return JSON.stringify({ commit, sha256 }) + '\n' }
