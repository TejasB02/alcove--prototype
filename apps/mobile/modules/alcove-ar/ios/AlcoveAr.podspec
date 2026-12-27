Pod::Spec.new do |s|
  s.name           = 'AlcoveAr'
  s.version        = '0.0.0'
  s.summary        = 'Room scanning and furniture placement for Alcove+'
  s.author         = 'Alcove+'
  s.homepage       = 'https://example.com'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'ARKit', 'QuickLook', 'RoomPlan'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
