import Foundation
import FoundationModels

@main struct Agent {
 static func main() async {
   let model = SystemLanguageModel.default
   guard case .available = model.availability else { print("unavailable"); return }
   do {
     let session = LanguageModelSession(instructions: """
     You translate a landscape editor request to actions. Use morning for dawn, sunset for golden hour, mist for fog, calm for tranquil water, optimize for faster rendering or a frame rate target, profile for inspecting performance, bounce for indirect lighting, lamp for adding a light, tree for adding a tree, libraryModel for placing an existing imported model. Use meadowPath for a moving camera shot through a meadow, metallic or matte for material edits on the selected object. Use none for unsupported requests. Include each action once.
     """)
     let prompt = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
     let choices = "morning sunset midday mist clearAir overcast blueSky brighter darker bounce calm rapids breeze stillAir wet flowers lush cinematic focus optimize profile tree lamp stones libraryModel meadowPath metallic matte none".components(separatedBy: " ")
     let action = DynamicGenerationSchema(name:"Direction", anyOf:choices)
     let list = DynamicGenerationSchema(arrayOf:action,minimumElements:1,maximumElements:6)
     let root = DynamicGenerationSchema(name:"Plan",properties:[.init(name:"directions",schema:list)])
     let schema = try GenerationSchema(root:root,dependencies:[])
     let result = try await session.respond(to: prompt, schema:schema, options: GenerationOptions(sampling: .greedy))
     print(try result.content.value([String].self,forProperty:"directions").joined(separator:","))
   } catch { print("unavailable") }
 }
}
